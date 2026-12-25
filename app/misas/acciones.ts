'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede, type Capacidad } from '@/lib/permisos'
import { ordenDeInsercion, reordenar } from '@/lib/motores/misa'
import { validarInscripcion } from '@/lib/motores/inscripcion'
import { esTonoDeMisa } from '@/lib/motores/tono-en-la-misa'
import { obtenerMisa } from '@/lib/datos/misas'
import { hoyISO } from '@/lib/datos/historial'

/**
 * Escrituras de misas (H6).
 *
 * Toda acción comprueba el rol en el SERVIDOR además de la RLS (PRD §8.3): sin
 * esa comprobación, la RLS rechaza en silencio afectando cero filas y el
 * director-que-no-lo-es cree que guardó. La RLS sigue siendo la seguridad; esto
 * es lo que convierte un rechazo mudo en un mensaje.
 */

export type Resultado = { ok: true } | { ok: false; error: string }

const NO_HABILITADO = 'No tienes permiso para editar las celebraciones de este coro.'

/** Sesión + capacidad + el coro activo, que es lo que las cuatro acciones necesitan. */
type Contexto = { ok: false; error: string } | { ok: true; coroId: string }

async function exigir(capacidad: Capacidad): Promise<Contexto> {
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!sesion.coroActivo) return { ok: false, error: 'No tienes un coro activo.' }
  if (!puede(sesion.sujeto, capacidad)) return { ok: false, error: NO_HABILITADO }
  return { ok: true, coroId: sesion.coroActivo.id }
}

// -----------------------------------------------------------------------------

const Crear = z.object({
  nombre: z.string().trim().min(1, 'Ponle un nombre a la celebración.'),
  // Vacío es válido: una misa sin fecha es legítima (PRD §18-6).
  fecha: z.string().trim().optional(),
  // 2026-12-24 · Matrimonio, Bautizo o Ensayo; vacío = misa de siempre.
  tipo: z.enum(['', 'matrimonio', 'bautizo', 'ensayo']).optional(),
})

export async function crearMisa(raw: unknown): Promise<Resultado> {
  const datos = Crear.safeParse(raw)
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa los datos.' }
  }

  const ctx = await exigir('editar_misa')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('misas')
    .insert({
      coro_id: ctx.coroId,
      nombre: datos.data.nombre,
      fecha: datos.data.fecha || null,
      tipo_celebracion: datos.data.tipo || null,
    })
    .select('id')
    .single()

  if (error || !data) return { ok: false, error: 'No pudimos crear la celebración.' }

  revalidatePath('/misas')
  redirect(`/misas/${data.id}/editar`)
}

// -----------------------------------------------------------------------------

const Agregar = z.object({
  misaId: z.string().uuid(),
  cantoId: z.string().uuid(),
  momentoId: z.string().uuid(),
  // Solo lo manda «Deshacer» de un quitado: el canto vuelve con su tono fijado.
  transposicion: z.unknown().refine(esTonoDeMisa).optional(),
})

/**
 * Agrega un canto a la misa, en la posición que le toca por su momento.
 *
 * El orden lo decide el motor puro, no esta función: acá solo se lee el estado
 * actual, se le pregunta al motor dónde va, y se corren los que quedan detrás.
 */
export async function agregarCanto(raw: unknown): Promise<Resultado> {
  const datos = Agregar.safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }

  const ctx = await exigir('asignar_cantos_misa')
  if (!ctx.ok) return ctx

  const misa = await obtenerMisa(datos.data.misaId)
  if (!misa) return { ok: false, error: 'No tienes acceso a esta celebración.' }

  const supabase = await createClient()

  const { data: momento } = await supabase
    .from('momentos_liturgicos')
    .select('orden, celebracion')
    .eq('id', datos.data.momentoId)
    .maybeSingle()
  if (!momento) return { ok: false, error: 'Ese momento litúrgico no existe.' }
  // Un momento propio (Entrada de los novios…) solo va en su celebración.
  if (momento.celebracion && momento.celebracion !== misa.tipoCelebracion) {
    return { ok: false, error: 'Ese momento es de otra celebración.' }
  }
  // Una celebración libre (Ensayo) no tiene los momentos de toda misa.
  if (!momento.celebracion && misa.tipoCelebracion) {
    const { data: tipo } = await supabase
      .from('celebraciones')
      .select('libre')
      .eq('codigo', misa.tipoCelebracion)
      .maybeSingle()
    if (tipo?.libre) return { ok: false, error: 'Un ensayo no tiene ese momento.' }
  }

  const posicion = ordenDeInsercion(
    misa.cantos.map((c) => ({ orden: c.orden, momentoOrden: c.momentoOrden })),
    momento.orden
  )

  // Se renumera TODO en una pasada y se escribe con el nuevo ya intercalado.
  // Correr solo los de atrás dejaría el índice único peleando con las
  // posiciones intermedias durante la actualización.
  const idsFinales = [...misa.cantos.map((c) => c.id)]
  idsFinales.splice(posicion, 0, '__nuevo__')

  const { error: errInsert } = await supabase.from('misa_cantos').insert({
    misa_id: datos.data.misaId,
    canto_id: datos.data.cantoId,
    momento_id: datos.data.momentoId,
    // Provisorio y fuera de rango de los existentes, para no chocar con el
    // índice único antes de la renumeración de abajo.
    orden: misa.cantos.length + 1000,
    coro_id: misa.coroId,
    transposicion: (datos.data.transposicion as number | null | undefined) ?? null,
  })

  if (errInsert) {
    const yaEstaba = errInsert.code === '23505'
    return {
      ok: false,
      error: yaEstaba ? 'Ese canto ya está en la celebración.' : 'No pudimos agregar el canto.',
    }
  }

  const { data: recien } = await supabase
    .from('misa_cantos')
    .select('id')
    .eq('misa_id', datos.data.misaId)
    .eq('canto_id', datos.data.cantoId)
    .maybeSingle()

  if (recien) {
    const finales = idsFinales.map((id) => (id === '__nuevo__' ? recien.id : id))
    await escribirOrden(finales)
  }

  revalidatePath(`/misas/${datos.data.misaId}`)
  revalidatePath(`/misas/${datos.data.misaId}/editar`)
  return { ok: true }
}

// -----------------------------------------------------------------------------

const Quitar = z.object({
  misaId: z.string().uuid(),
  filaId: z.string().uuid(),
})

export async function quitarCanto(raw: unknown): Promise<Resultado> {
  const datos = Quitar.safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }

  const ctx = await exigir('quitar_canto_misa')
  if (!ctx.ok) return ctx

  const misa = await obtenerMisa(datos.data.misaId)
  if (!misa) return { ok: false, error: 'No tienes acceso a esta celebración.' }

  const supabase = await createClient()
  const { data: borradas, error } = await supabase
    .from('misa_cantos')
    .delete()
    .eq('id', datos.data.filaId)
    .select('id')

  if (error) return { ok: false, error: 'No pudimos quitar el canto.' }
  // Cero filas sin error es la RLS diciendo que no (§14), o que ya no estaba.
  if (!borradas?.length) return { ok: false, error: 'Ese canto ya no está en la celebración, o no puedes quitarlo.' }

  // Quitar deja un hueco en el orden. Se renumera para que siga siendo
  // 0,1,2… y el recorrido no dependa de números arbitrarios.
  await escribirOrden(misa.cantos.filter((c) => c.id !== datos.data.filaId).map((c) => c.id))

  revalidatePath(`/misas/${datos.data.misaId}`)
  revalidatePath(`/misas/${datos.data.misaId}/editar`)
  // El Inicio cuenta y lista los cantos de la próxima misa.
  revalidatePath('/')
  return { ok: true }
}

// -----------------------------------------------------------------------------

const Mover = z.object({
  misaId: z.string().uuid(),
  filaId: z.string().uuid(),
  direccion: z.enum(['arriba', 'abajo']),
})

/**
 * Mueve un canto una posición DENTRO DE SU SEGMENTO (2026-11-18): la pantalla
 * agrupa por momento litúrgico, así que subir/bajar cruza al vecino del mismo
 * momento, no al de la lista plana. Si no hay vecino en ese segmento, no hace
 * nada (ya está en la punta).
 */
export async function moverCanto(raw: unknown): Promise<Resultado> {
  const datos = Mover.safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }

  const ctx = await exigir('asignar_cantos_misa')
  if (!ctx.ok) return ctx

  const misa = await obtenerMisa(datos.data.misaId)
  if (!misa) return { ok: false, error: 'No tienes acceso a esta celebración.' }

  const fila = misa.cantos.find((c) => c.id === datos.data.filaId)
  if (!fila) return { ok: true }

  // Los vecinos del MISMO segmento, en el orden en que están dentro de él.
  const delMismo = misa.cantos
    .map((c, posicion) => ({ c, posicion }))
    .filter(({ c }) => c.momentoOrden === fila.momentoOrden)
  const k = delMismo.findIndex(({ c }) => c.id === fila.id)
  const vecino = datos.data.direccion === 'arriba' ? delMismo[k - 1] : delMismo[k + 1]
  if (!vecino) return { ok: true } // ya está en la punta del segmento

  const ids = misa.cantos.map((c) => c.id)
  const i = delMismo[k].posicion
  const j = vecino.posicion
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  await escribirOrden(ids)

  revalidatePath(`/misas/${datos.data.misaId}`)
  revalidatePath(`/misas/${datos.data.misaId}/editar`)
  return { ok: true }
}

// -----------------------------------------------------------------------------

/**
 * Escribe el orden que decidió el motor.
 *
 * En dos pasadas por el índice único `(misa_id, orden)`: primero todos a
 * un rango que no puede chocar, después a su posición final. Sin esto, mover el
 * 2 al 1 falla mientras el 1 todavía ocupa esa posición.
 */
async function escribirOrden(idsEnOrden: string[]) {
  const supabase = await createClient()
  const finales = reordenar(idsEnOrden)

  for (const { id, orden } of finales) {
    await supabase.from('misa_cantos').update({ orden: orden + 10000 }).eq('id', id)
  }
  for (const { id, orden } of finales) {
    await supabase.from('misa_cantos').update({ orden }).eq('id', id)
  }
}

// -----------------------------------------------------------------------------
// H15 · Inscripción a la misa
// -----------------------------------------------------------------------------
/**
 * Las dos únicas escrituras del miembro en dato que el coro entero lee (§19.5).
 *
 * El `perfil_id` sale de la SESIÓN, nunca del formulario. Aunque alguien mande
 * otro en el POST no hay dónde ponerlo — y si lo hubiera,
 * `misa_participante_write` lo rechazaría: la política es
 * `perfil_id = auth.uid()`.
 *
 * El `coro_id` sale de la MISA y no del coro activo de la sesión. Parecen lo
 * mismo y no lo son: mandar el coro activo dejaría que alguien se inscribiera a
 * una misa ajena poniendo su propio coro. La foránea compuesta de la migración
 * lo haría fallar igual, pero fallar con un error de integridad no es lo mismo
 * que no intentarlo.
 */
export async function guardarMiInscripcion(
  misaId: string,
  raw: { aporte: unknown; instrumento: unknown }
): Promise<Resultado> {
  const id = z.string().uuid().safeParse(misaId)
  if (!id.success) return { ok: false, error: 'Esa celebración no existe.' }

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'inscribirse_a_misa')) {
    return { ok: false, error: 'No perteneces a este coro.' }
  }

  const validacion = validarInscripcion(raw)
  if (!validacion.ok) return { ok: false, error: validacion.error }

  // La misa se lee con la RLS puesta: si no sale, no hay acceso, y de paso trae
  // el coro al que de verdad pertenece.
  const misa = await obtenerMisa(id.data)
  if (!misa) return { ok: false, error: 'No tienes acceso a esta celebración.' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('misa_participante')
    .upsert(
      {
        misa_id: id.data,
        perfil_id: sesion.usuarioId,
        coro_id: misa.coroId,
        aporte: validacion.limpio.aporte,
        instrumento: validacion.limpio.instrumento,
      },
      { onConflict: 'misa_id,perfil_id' }
    )
    .select('perfil_id')
    .maybeSingle()

  if (error) return { ok: false, error: 'No pudimos guardar tu inscripción.' }
  // Cero filas sin error es la RLS diciendo que no (§14).
  if (!data) return { ok: false, error: 'No perteneces a este coro.' }

  revalidatePath(`/misas/${id.data}`)
  revalidatePath('/misas')
  return { ok: true }
}

export async function retirarMiInscripcion(misaId: string): Promise<Resultado> {
  const id = z.string().uuid().safeParse(misaId)
  if (!id.success) return { ok: false, error: 'Esa celebración no existe.' }

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'inscribirse_a_misa')) {
    return { ok: false, error: 'No perteneces a este coro.' }
  }

  const supabase = await createClient()
  // El `eq` sobre el perfil propio no es redundante con la RLS: es lo que hace
  // que un borrado mal armado no dependa de la política para no llevarse la
  // fila de otro. La RLS es la seguridad; esto es no apoyarse solo en ella.
  const { error } = await supabase
    .from('misa_participante')
    .delete()
    .eq('misa_id', id.data)
    .eq('perfil_id', sesion.usuarioId)

  if (error) return { ok: false, error: 'No pudimos retirar tu inscripción.' }

  revalidatePath(`/misas/${id.data}`)
  revalidatePath('/misas')
  return { ok: true }
}

/**
 * H27 · El tono en que va un canto en esta misa (`null` = sin fijar).
 *
 * Es escribir la fila de la misa, así que es del director (`asignar_cantos_misa`)
 * y la RLS de `misa_cantos` lo vuelve a decidir. El `.select()` está para
 * distinguir «no se pudo» de «la RLS dejó 0 filas»: un update que no toca nada
 * no da error, y sin esto el director creería que quedó guardado.
 */
const CambiarTono = z.object({
  misaId: z.string().uuid(),
  filaId: z.string().uuid(),
  transposicion: z.unknown().refine(esTonoDeMisa),
})

export async function cambiarTono(raw: unknown): Promise<Resultado> {
  const datos = CambiarTono.safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Ese tono no está disponible.' }

  const ctx = await exigir('asignar_cantos_misa')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('misa_cantos')
    .update({ transposicion: datos.data.transposicion as number | null })
    .eq('id', datos.data.filaId)
    .eq('misa_id', datos.data.misaId)
    .select('id')

  if (error || !data?.length) return { ok: false, error: 'No pudimos cambiar el tono.' }

  revalidatePath(`/misas/${datos.data.misaId}`, 'layout')
  revalidatePath('/')
  return { ok: true }
}


/**
 * Archiva una misa que ya pasó (el dueño, 2026-11-20): sale de la app, queda en
 * la base como respaldo. No borra la misa ni sus cantos, y el historial de lo
 * que se cantó sigue contando.
 */
export async function archivarMisa(misaId: string): Promise<Resultado> {
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'editar_misa')) return { ok: false, error: NO_HABILITADO }

  const supabase = await createClient()
  const { data: misa } = await supabase.from('misas').select('id, fecha').eq('id', misaId).maybeSingle()
  if (!misa) return { ok: false, error: 'No tienes acceso a esta celebración.' }
  if (!misa.fecha || misa.fecha >= hoyISO()) {
    return { ok: false, error: 'Solo se archivan celebraciones que ya pasaron.' }
  }

  const { error } = await supabase.from('misas').update({ archivada: true }).eq('id', misaId)
  if (error) return { ok: false, error: 'No pudimos archivar la celebración.' }

  revalidatePath('/misas')
  revalidatePath('/')
  return { ok: true }
}

// -----------------------------------------------------------------------------
// H31 · Celebración y lugar de la misa (texto libre)
// -----------------------------------------------------------------------------

/**
 * El contexto de la misa: la celebración («Domingo 33 del Tiempo Ordinario») y
 * el lugar («Capilla del colegio»). Es texto libre, como el nombre; vacío se
 * guarda como NULL para no distinguir «sin indicar» de «indicado en blanco».
 *
 * Va por `editar_misa`, igual que crear y archivar, y la RLS de `misas` vuelve
 * a decidir. El `.select()` está para distinguir «no se pudo» de «la RLS dejó 0
 * filas»: un update que no toca nada no da error, y sin esto el director
 * creería que quedó guardado.
 */
const ContextoDeMisa = z.object({
  misaId: z.string().uuid(),
  celebracion: z
    .string()
    .trim()
    .max(200, 'La celebración no puede pasar de 200 caracteres.')
    .optional(),
  lugar: z.string().trim().max(200, 'El lugar no puede pasar de 200 caracteres.').optional(),
})

export async function guardarContextoDeMisa(raw: unknown): Promise<Resultado> {
  const datos = ContextoDeMisa.safeParse(raw)
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa los datos.' }
  }

  const ctx = await exigir('editar_misa')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  // 2026-12-25 · La pantalla ya no edita el texto «celebración»: solo se
  // escribe lo que llega, para no borrar lo que una misa vieja tenga guardado.
  const cambios: { celebracion?: string | null; lugar?: string | null } = {}
  if (datos.data.celebracion !== undefined) cambios.celebracion = datos.data.celebracion || null
  if (datos.data.lugar !== undefined) cambios.lugar = datos.data.lugar || null
  const { data, error } = await supabase
    .from('misas')
    .update(cambios)
    .eq('id', datos.data.misaId)
    .select('id')

  if (error) return { ok: false, error: 'No pudimos guardar el lugar.' }
  // Cero filas sin error es la RLS diciendo que no (§14): la misa no es de un
  // coro que este usuario pueda editar.
  if (!data?.length) return { ok: false, error: 'No tienes acceso a esta celebración.' }

  revalidatePath('/misas')
  revalidatePath(`/misas/${datos.data.misaId}`)
  // Hoy también muestra la celebración y el lugar en sus íconos.
  revalidatePath('/')
  return { ok: true }
}
