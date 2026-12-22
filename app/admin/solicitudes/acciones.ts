'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { normalizarEmail } from '@/lib/motores/invitacion'
import { decidirSumar } from '@/lib/motores/solicitud'
import { crearInvitacion } from '@/lib/invitacion/crear'
import { insertarCoro } from '@/lib/coro/crear'
import { textoAvisoDescarte, ventanaWhatsApp } from '@/lib/motores/aviso-descarte'
import { avisarPorWhatsApp } from '@/lib/bot/avisar'

/**
 * Resolver una solicitud del bot — spec 2026-12-20-qr-bot-solicitudes §5.
 *
 * obtenerSesion → puede('resolver_solicitud') → zod → solo si la solicitud
 * está `pendiente` → escribir con la sesión del admin (la RLS vuelve a
 * decidir; la rama `miembro` de `invitacion_insert` permite al admin invitar
 * miembros a cualquier coro). Sin cliente admin acá: el envío del correo vive
 * en `crearInvitacion`, la excepción ya aprobada.
 */

/** `whatsapp`: solo al descartar; si se le avisó a la persona, si falló o si no se pidió. */
type Resultado =
  | { ok: true; aviso?: string; whatsapp?: 'enviado' | 'fallo' | 'no' }
  | { ok: false; error: string }

const Id = z.string().uuid('Esa solicitud no es válida.')

const CrearCoroDesde = z.object({
  solicitudId: Id,
  nombre: z.string().trim().min(1, 'Ponle un nombre al coro.'),
  parroquia: z.string().trim().optional(),
})

const Sumar = z.object({
  solicitudId: Id,
  coroId: z.string().uuid('Elige un coro.'),
})

const Descartar = z.object({
  solicitudId: Id,
  nota: z.string().trim().max(500, 'La nota es muy larga.').optional(),
  avisar: z.boolean().default(false),
})

const AgregarCorreo = z.object({
  solicitudId: Id,
  email: z.string().trim().pipe(z.email('Ese correo no parece válido.')),
})

const YaResuelta = 'Esta solicitud ya fue resuelta.'

async function exigirAdmin() {
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false as const, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'resolver_solicitud')) {
    return { ok: false as const, error: 'Resolver solicitudes es trabajo de un administrador.' }
  }
  return { ok: true as const, sesion }
}

type Supabase = Awaited<ReturnType<typeof createClient>>

type Pendiente =
  | { ok: false; error: string }
  | { ok: true; email: string | null }

/** Lee la solicitud con la sesión del admin y exige que siga pendiente. */
async function leerPendiente(supabase: Supabase, id: string): Promise<Pendiente> {
  const { data, error } = await supabase
    .from('solicitud')
    .select('estado, email')
    .eq('id', id)
    .maybeSingle()
  if (error) return { ok: false, error: 'No pudimos leer la solicitud.' }
  if (!data) return { ok: false, error: 'Esa solicitud no existe o ya no puedes verla.' }
  if (data.estado !== 'pendiente') return { ok: false, error: YaResuelta }
  return { ok: true, email: (data.email as string | null) ?? null }
}

/**
 * Marca la solicitud como resuelta SOLO si sigue pendiente (dos clics o dos
 * pestañas no la resuelven dos veces). `select` confirma que se actualizó.
 */
async function cerrar(
  supabase: Supabase,
  id: string,
  resuelta: {
    estado: 'aprobada_coro_nuevo' | 'aprobada_miembro' | 'descartada'
    resueltaPor: string
    coroId?: string
    invitacionId?: string
    nota?: string
  }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from('solicitud')
    .update({
      estado: resuelta.estado,
      resuelta_por: resuelta.resueltaPor,
      resuelta_en: new Date().toISOString(),
      coro_id: resuelta.coroId ?? null,
      invitacion_id: resuelta.invitacionId ?? null,
      nota: resuelta.nota || null,
    })
    .eq('id', id)
    .eq('estado', 'pendiente')
    .select('id')
  if (error) return { ok: false, error: 'No pudimos guardar la resolución de la solicitud.' }
  if (!data || data.length === 0) return { ok: false, error: YaResuelta }
  return { ok: true }
}

function refrescar(id: string) {
  revalidatePath('/admin/solicitudes')
  revalidatePath(`/admin/solicitudes/${id}`)
  revalidatePath('/admin/perfiles')
}

const SIN_CORREO = 'La solicitud no tiene correo: no hay a dónde mandar la invitación.'

// --- Crear coro nuevo -------------------------------------------------------------

export async function crearCoroDesdeSolicitud(raw: unknown): Promise<Resultado> {
  const datos = CrearCoroDesde.safeParse(raw)
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa los datos.' }
  }
  const quien = await exigirAdmin()
  if (!quien.ok) return quien
  const { sesion } = quien

  const supabase = await createClient()
  const pendiente = await leerPendiente(supabase, datos.data.solicitudId)
  if (!pendiente.ok) return pendiente
  if (!pendiente.email) return { ok: false, error: SIN_CORREO }

  const coro = await insertarCoro(supabase, datos.data)
  if (!coro.ok) return coro

  const inv = await crearInvitacion(supabase, {
    email: normalizarEmail(pendiente.email),
    coroId: coro.coroId,
    rolLocal: 'director',
    creadaPor: sesion.usuarioId,
  })
  if (!inv.ok) {
    // Sin invitación el coro quedaría huérfano y el reintento chocaría con
    // «Ya existe un coro con ese nombre»: se deshace (el admin puede borrar coros).
    await supabase.from('coros').delete().eq('id', coro.coroId)
    return inv
  }

  const cierre = await cerrar(supabase, datos.data.solicitudId, {
    estado: 'aprobada_coro_nuevo',
    resueltaPor: sesion.usuarioId,
    coroId: coro.coroId,
    invitacionId: inv.invitacionId,
  })
  refrescar(datos.data.solicitudId)
  if (!cierre.ok) return cierre
  return inv.envioError ? { ok: true, aviso: inv.envioError } : { ok: true }
}

// --- Sumar como miembro -----------------------------------------------------------

/** Los correos de quienes ya tienen acceso al coro (sesión del admin; la RLS recorta). */
async function correosDelCoro(supabase: Supabase, coroId: string): Promise<string[] | null> {
  const { data: accesos, error } = await supabase
    .from('coro_acceso')
    .select('perfil_id')
    .eq('coro_id', coroId)
  if (error) return null
  const ids = (accesos ?? []).map((a) => a.perfil_id as string)
  if (ids.length === 0) return []
  const { data: perfiles, error: e2 } = await supabase.from('perfiles').select('email').in('id', ids)
  if (e2) return null
  return (perfiles ?? []).map((p) => p.email as string)
}

export async function sumarComoMiembro(raw: unknown): Promise<Resultado> {
  const datos = Sumar.safeParse(raw)
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa los datos.' }
  }
  const quien = await exigirAdmin()
  if (!quien.ok) return quien
  const { sesion } = quien

  const supabase = await createClient()
  const pendiente = await leerPendiente(supabase, datos.data.solicitudId)
  if (!pendiente.ok) return pendiente
  if (!pendiente.email) return { ok: false, error: SIN_CORREO }

  const miembros = await correosDelCoro(supabase, datos.data.coroId)
  if (miembros === null) return { ok: false, error: 'No pudimos revisar los miembros del coro.' }

  const veredicto = decidirSumar({ email: pendiente.email, miembrosDelCoro: miembros })
  if (!veredicto.ok) return veredicto

  const inv = await crearInvitacion(supabase, {
    email: normalizarEmail(pendiente.email),
    coroId: datos.data.coroId,
    rolLocal: 'miembro',
    creadaPor: sesion.usuarioId,
  })
  if (!inv.ok) return inv

  const cierre = await cerrar(supabase, datos.data.solicitudId, {
    estado: 'aprobada_miembro',
    resueltaPor: sesion.usuarioId,
    coroId: datos.data.coroId,
    invitacionId: inv.invitacionId,
  })
  refrescar(datos.data.solicitudId)
  if (!cierre.ok) return cierre
  return inv.envioError ? { ok: true, aviso: inv.envioError } : { ok: true }
}

// --- Agregar correo ---------------------------------------------------------------

/**
 * Quien no tenía correo al hablar con el bot (respondió «0») llega sin él: el
 * admin se lo pide por WhatsApp y lo agrega acá. Solo a una solicitud pendiente
 * y que siga sin correo: no pisa uno que ya esté.
 */
export async function agregarCorreo(raw: unknown): Promise<Resultado> {
  const datos = AgregarCorreo.safeParse(raw)
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa los datos.' }
  }
  const quien = await exigirAdmin()
  if (!quien.ok) return quien

  const supabase = await createClient()
  const pendiente = await leerPendiente(supabase, datos.data.solicitudId)
  if (!pendiente.ok) return pendiente
  if (pendiente.email) return { ok: false, error: 'Esta solicitud ya tiene correo.' }

  const { data, error } = await supabase
    .from('solicitud')
    .update({ email: normalizarEmail(datos.data.email) })
    .eq('id', datos.data.solicitudId)
    .eq('estado', 'pendiente')
    .is('email', null)
    .select('id')
  if (error) return { ok: false, error: 'No pudimos guardar el correo.' }
  if (!data || data.length === 0) return { ok: false, error: 'La solicitud cambió mientras tanto. Recarga la página.' }
  refrescar(datos.data.solicitudId)
  return { ok: true }
}

// --- Descartar --------------------------------------------------------------------

/** No avisa a la persona (decisión abierta del dueño). */
export async function descartarSolicitud(raw: unknown): Promise<Resultado> {
  const datos = Descartar.safeParse(raw)
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa los datos.' }
  }
  const quien = await exigirAdmin()
  if (!quien.ok) return quien

  const supabase = await createClient()
  const pendiente = await leerPendiente(supabase, datos.data.solicitudId)
  if (!pendiente.ok) return pendiente

  const cierre = await cerrar(supabase, datos.data.solicitudId, {
    estado: 'descartada',
    resueltaPor: quien.sesion.usuarioId,
    nota: datos.data.nota,
  })
  if (!cierre.ok) {
    refrescar(datos.data.solicitudId)
    return cierre
  }
  // El descarte ya quedó hecho: el aviso es aparte y nunca lo deshace. Como
  // `cerrar` solo cierra una vez, un doble clic no avisa dos veces.
  const whatsapp = datos.data.avisar ? await avisarDescarte(supabase, datos.data.solicitudId) : 'no'
  refrescar(datos.data.solicitudId)
  return { ok: true, whatsapp }
}

/**
 * Le avisa por WhatsApp a quien se descartó, si la ventana de 24 h sigue
 * abierta (spec 2026-12-22-aviso-al-descartar). Si sale, registra cuándo.
 */
async function avisarDescarte(supabase: Supabase, id: string): Promise<'enviado' | 'fallo'> {
  const { data } = await supabase
    .from('solicitud')
    .select('telefono, nombre, bot_conversacion(updated_at)')
    .eq('id', id)
    .maybeSingle()
  if (!data) return 'fallo'
  const conv = data.bot_conversacion as { updated_at?: string } | { updated_at?: string }[] | null
  const ultimo = (Array.isArray(conv) ? conv[0] : conv)?.updated_at ?? null
  if (!ventanaWhatsApp(ultimo, new Date()).abierta) return 'fallo'

  const envio = await avisarPorWhatsApp(data.telefono as string, textoAvisoDescarte(data.nombre as string | null))
  if (!envio.ok) {
    console.warn('[solicitudes] no salió el aviso de descarte:', envio.motivo)
    return 'fallo'
  }
  await supabase.from('solicitud').update({ aviso_descarte_en: new Date().toISOString() }).eq('id', id)
  return 'enviado'
}
