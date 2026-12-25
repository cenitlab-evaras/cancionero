'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { obtenerSesion } from '@/lib/sesion'
import { inicioDelDia } from '@/lib/motores/fecha'
import {
  BUCKET_FEEDBACK,
  quedanHoy,
  revisarFeedback,
  rutaDeCaptura,
} from '@/lib/motores/feedback'

/**
 * Enviar y revisar comentarios con captura — docs/superpowers/specs/2026-12-22-feedback-design.md.
 *
 * obtenerSesion → aprobado → motor (`revisarFeedback`, con los bytes REALES del
 * archivo) → captura al bucket con la sesión del usuario → insert con la
 * sesión del usuario → la RLS y el trigger vuelven a decidir.
 *
 * CLIENTE ADMIN — una excepción aprobada, solo en el servidor y solo aquí:
 *   · Si la captura ya subió pero el insert falla, se borra ESA ruta con el
 *     cliente admin. La RLS de Storage no da delete a nadie (una captura no se
 *     pisa ni se borra), así que sin esto cada fallo dejaría un archivo huérfano
 *     gastando el cupo de 5 subidas del día.
 *   (La otra excepción, la purga de capturas revisadas a los 30 días, vive en
 *   `lib/datos/feedback.ts`.)
 */

export type EstadoEnvio = {
  ok: boolean
  mensaje: string | null
  quedan: number | null
  /** Sube en cada envío: el cliente lo compara para saber que llegó un resultado nuevo. */
  vez: number
}

const SIN_SESION = 'Tu sesión expiró. Vuelve a entrar.'
const NO_ENVIO = 'No pudimos enviar tu comentario. Inténtalo de nuevo.'

/**
 * Cuántos comentarios le quedan hoy a quien tiene la sesión (el día corta en
 * Santiago); `null` si no se pudo saber. Un error de la base NUNCA es «0»: eso
 * mostraría la pantalla de tope y bloquearía el envío por una falla pasajera
 * (el trigger sigue haciendo cumplir el tope).
 */
export async function cuantosQuedanHoy(): Promise<number | null> {
  const sesion = await obtenerSesion()
  if (!sesion) return null
  // El admin no tiene tope: ni se cuenta (la base tampoco lo cuenta).
  if (sesion.sujeto.rol === 'admin') return quedanHoy(0, true)
  const supabase = await createClient()
  // El mismo corte que el trigger `feedback_tope_diario`, calculado en el servidor.
  const { count, error } = await supabase
    .from('feedback')
    .select('id', { count: 'exact', head: true })
    .eq('autor_id', sesion.usuarioId)
    .gte('created_at', inicioDelDia(new Date()).toISOString())
  if (error) {
    console.error('feedback: no se pudo contar los de hoy', error.message)
    return null
  }
  return quedanHoy(count ?? 0)
}

function contextoDe(crudo: FormDataEntryValue | null): unknown {
  if (typeof crudo !== 'string') return {}
  try {
    return JSON.parse(crudo)
  } catch {
    return {}
  }
}

export async function enviarFeedback(previo: EstadoEnvio, formData: FormData): Promise<EstadoEnvio> {
  const vez = previo.vez + 1
  const falla = (mensaje: string, quedan: number | null = previo.quedan): EstadoEnvio => ({
    ok: false,
    mensaje,
    quedan,
    vez,
  })

  const sesion = await obtenerSesion()
  if (!sesion) return falla(SIN_SESION)
  if (!sesion.sujeto.aprobado) return falla('Tu cuenta todavía no está aprobada.')

  const archivo = formData.get('imagen')
  // Sin captura elegida, el navegador manda un File vacío: eso es «sin imagen».
  const conArchivo = archivo instanceof File && archivo.size > 0
  const imagen = conArchivo
    ? { bytes: new Uint8Array(await archivo.arrayBuffer()), mime: archivo.type }
    : null

  const revision = revisarFeedback({
    texto: formData.get('texto'),
    tipo: formData.get('tipo'),
    ruta: formData.get('ruta'),
    contexto: contextoDe(formData.get('contexto')),
    imagen,
  })
  if (!revision.ok) return falla(revision.mensaje)

  // Sin cupo no se sube nada: el trigger rechazaría el insert y habría que deshacer la subida.
  const quedaAntes = await cuantosQuedanHoy()
  // `null` = no se pudo contar: se intenta igual, el trigger decide.
  if (quedaAntes !== null && quedaAntes <= 0) return falla('Llegaste a 5 comentarios hoy.', 0)

  const supabase = await createClient()
  const usuarioId = sesion.usuarioId

  let rutaImagen: string | null = null
  if (imagen) {
    rutaImagen = rutaDeCaptura(usuarioId, Date.now())
    const { error } = await supabase.storage
      .from(BUCKET_FEEDBACK)
      .upload(rutaImagen, imagen.bytes, { contentType: 'image/jpeg', upsert: false })
    if (error) {
      console.error('feedback: no se pudo subir la captura', error.message)
      return falla('No pudimos subir la captura. Inténtalo de nuevo, o envía el comentario sin ella.')
    }
  }

  // Solo las columnas del grant de insert; id, estado y fechas los pone la base.
  const { error } = await supabase.from('feedback').insert({
    autor_id: usuarioId,
    tipo: revision.tipo,
    texto: revision.texto,
    ruta: revision.ruta,
    contexto: revision.contexto,
    imagen: rutaImagen,
  })

  if (error) {
    if (rutaImagen) await deshacerSubida(rutaImagen)
    // El trigger del tope diario habla claro: su mensaje se devuelve tal cual.
    if (error.code === 'P0001') return falla(error.message, 0)
    console.error('feedback: no se pudo guardar el comentario', error.message)
    return falla(NO_ENVIO)
  }

  return { ok: true, mensaje: null, quedan: await cuantosQuedanHoy(), vez }
}

/** Excepción aprobada del cliente admin: borra la captura que quedó sin comentario. Nunca lanza. */
async function deshacerSubida(ruta: string): Promise<void> {
  try {
    const { error } = await createAdminClient().storage.from(BUCKET_FEEDBACK).remove([ruta])
    if (error) throw error
  } catch (e) {
    console.error('feedback: no se pudo borrar la captura huérfana', ruta, e)
  }
}

const Marca = z.object({ id: z.string().uuid('Ese comentario no es válido.'), revisado: z.boolean() })

/** El admin marca un comentario como revisado, o lo vuelve a «nuevo». */
export async function marcarFeedback(
  id: string,
  revisado: boolean
): Promise<{ ok: boolean; mensaje?: string }> {
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, mensaje: SIN_SESION }
  if (sesion.sujeto.rol !== 'admin' || !sesion.sujeto.aprobado) {
    return { ok: false, mensaje: 'Revisar comentarios es trabajo de un administrador.' }
  }
  const datos = Marca.safeParse({ id, revisado })
  if (!datos.success) return { ok: false, mensaje: datos.error.issues[0].message }

  const supabase = await createClient()
  let cambio = supabase
    .from('feedback')
    .update({
      estado: datos.data.revisado ? 'revisado' : 'nuevo',
      revisado_en: datos.data.revisado ? new Date().toISOString() : null,
    })
    .eq('id', datos.data.id)
  // Marcar solo toca los que siguen `nuevo`: una doble pulsación o una pestaña
  // vieja no puede correr `revisado_en`, que es el reloj de los 30 días de la captura.
  if (datos.data.revisado) cambio = cambio.eq('estado', 'nuevo')
  const { data, error } = await cambio.select('id')
  if (error) {
    console.error('feedback: no se pudo marcar', error.message)
    return { ok: false, mensaje: 'No pudimos actualizar el comentario. Inténtalo de nuevo.' }
  }
  if (!data || data.length === 0) {
    // Cero filas porque ya estaba revisado: lo pedido ya es cierto.
    const ya = datos.data.revisado
      ? await supabase
          .from('feedback')
          .select('id')
          .eq('id', datos.data.id)
          .eq('estado', 'revisado')
          .maybeSingle()
      : null
    if (!ya?.data) return { ok: false, mensaje: 'Ese comentario no existe o ya no puedes verlo.' }
  }

  revalidatePath('/feedback/recibidos')
  return { ok: true }
}
