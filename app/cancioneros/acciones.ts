'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede, type Capacidad } from '@/lib/permisos'
import { reordenar } from '@/lib/motores/misa'
import { mover } from '@/lib/motores/orden-widgets'
import { ROTULO_MAX, TITULO_MAX } from '@/lib/motores/cancionero'
import { obtenerCancionero } from '@/lib/datos/cancioneros'

/**
 * Escrituras de los cancioneros personales
 * (docs/superpowers/specs/2026-12-25-cancioneros-personales-design.md).
 *
 * Mismo camino que el resto: sesión → capacidad → zod → escritura con la
 * sesión → la RLS decide. Cero filas sin error es la RLS diciendo que no: se
 * convierte en un mensaje, no en un «guardado».
 */

export type Resultado = { ok: true } | { ok: false; error: string }

const SIN_ACCESO = 'No tienes acceso a este cancionero.'
const SIN_PERMISO = 'No tienes permiso para armar cancioneros.'

type Contexto = { ok: false; error: string } | { ok: true; usuarioId: string; coroId: string }

async function exigir(capacidad: Capacidad, mensaje = SIN_PERMISO): Promise<Contexto> {
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!sesion.coroActivo) return { ok: false, error: 'No tienes un coro activo.' }
  if (!puede(sesion.sujeto, capacidad)) return { ok: false, error: mensaje }
  return { ok: true, usuarioId: sesion.usuarioId, coroId: sesion.coroActivo.id }
}

function revalidar(id?: string) {
  revalidatePath('/cancioneros')
  if (id) {
    revalidatePath(`/cancioneros/${id}`)
    revalidatePath(`/cancioneros/${id}/editar`)
  }
}

const Id = z.string().uuid()
const Titulo = z
  .string()
  .trim()
  .min(1, 'Ponle un título al cancionero.')
  .max(TITULO_MAX, `El título puede tener hasta ${TITULO_MAX} letras.`)

function primerError(e: z.ZodError): string {
  return e.issues[0]?.message ?? 'Revisa los datos.'
}

/** El cancionero tiene que ser mío; si no, null (la RLS igual lo rechazaría). */
async function cancioneroMio(id: string, usuarioId: string) {
  const c = await obtenerCancionero(id, usuarioId)
  return c && c.perfilId === usuarioId ? c : null
}

/** Marca el cambio en el cancionero (no hay trigger de `updated_at`). */
async function tocar(id: string) {
  const supabase = await createClient()
  await supabase.from('cancioneros').update({ updated_at: new Date().toISOString() }).eq('id', id)
}

// -----------------------------------------------------------------------------

export async function crearCancionero(raw: unknown): Promise<Resultado> {
  // `cantoId`: «Nuevo cancionero» desde la lectura de un canto lo crea ya con él.
  const datos = z.object({ titulo: Titulo, cantoId: Id.optional() }).safeParse(raw)
  if (!datos.success) return { ok: false, error: primerError(datos.error) }

  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cancioneros')
    .insert({ coro_id: ctx.coroId, titulo: datos.data.titulo })
    .select('id')
    .single()
  if (error || !data) return { ok: false, error: 'No pudimos crear el cancionero.' }

  if (datos.data.cantoId) {
    // La foránea compuesta exige que el canto sea del mismo coro; si no, no entra.
    await supabase
      .from('cancionero_cantos')
      .insert({ cancionero_id: data.id, coro_id: ctx.coroId, canto_id: datos.data.cantoId, orden: 0 })
  }

  revalidar()
  redirect(`/cancioneros/${data.id}/editar`)
}

export async function renombrarCancionero(raw: unknown): Promise<Resultado> {
  const datos = z.object({ id: Id, titulo: Titulo }).safeParse(raw)
  if (!datos.success) return { ok: false, error: primerError(datos.error) }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cancioneros')
    .update({ titulo: datos.data.titulo, updated_at: new Date().toISOString() })
    .eq('id', datos.data.id)
    .select('id')
  if (error) return { ok: false, error: 'No pudimos cambiar el título.' }
  if (!data?.length) return { ok: false, error: SIN_ACCESO }
  revalidar(datos.data.id)
  return { ok: true }
}

export async function borrarCancionero(raw: unknown): Promise<Resultado> {
  const datos = z.object({ id: Id }).safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { data, error } = await supabase.from('cancioneros').delete().eq('id', datos.data.id).select('id')
  if (error) return { ok: false, error: 'No pudimos borrar el cancionero.' }
  if (!data?.length) return { ok: false, error: SIN_ACCESO }
  revalidar()
  redirect('/cancioneros')
}

// -----------------------------------------------------------------------------
// Los cantos del cancionero
// -----------------------------------------------------------------------------

/**
 * Escribe el orden en dos pasadas (el índice único es diferido, pero cada
 * update de PostgREST es su propia transacción): primero a un rango que no
 * choca, después a la posición final.
 */
async function escribirOrden(idsEnOrden: string[]) {
  const supabase = await createClient()
  const finales = reordenar(idsEnOrden)
  for (const { id, orden } of finales) {
    await supabase.from('cancionero_cantos').update({ orden: orden + 10000 }).eq('id', id)
  }
  for (const { id, orden } of finales) {
    await supabase.from('cancionero_cantos').update({ orden }).eq('id', id)
  }
}

export async function agregarAlCancionero(raw: unknown): Promise<Resultado> {
  const datos = z.object({ id: Id, cantoId: Id }).safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const c = await cancioneroMio(datos.data.id, ctx.usuarioId)
  if (!c) return { ok: false, error: SIN_ACCESO }

  const supabase = await createClient()
  const { data: canto } = await supabase
    .from('cantos')
    .select('id, estado')
    .eq('id', datos.data.cantoId)
    .eq('coro_id', c.coroId)
    .maybeSingle()
  if (!canto) return { ok: false, error: 'Ese canto no está en el repertorio de tu coro.' }
  if (canto.estado === 'archivado') return { ok: false, error: 'Ese canto está archivado.' }
  if (c.cantos.some((f) => f.cantoId === datos.data.cantoId)) {
    return { ok: false, error: 'Ese canto ya está en el cancionero.' }
  }

  const orden = c.cantos.reduce((m, f) => Math.max(m, f.orden), -1) + 1
  const { error } = await supabase.from('cancionero_cantos').insert({
    cancionero_id: c.id,
    coro_id: c.coroId,
    canto_id: datos.data.cantoId,
    orden,
  })
  if (error) return { ok: false, error: 'No pudimos agregar el canto.' }

  await tocar(c.id)
  revalidar(c.id)
  return { ok: true }
}

export async function quitarDelCancionero(raw: unknown): Promise<Resultado> {
  const datos = z.object({ id: Id, filaId: Id }).safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const c = await cancioneroMio(datos.data.id, ctx.usuarioId)
  if (!c) return { ok: false, error: SIN_ACCESO }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cancionero_cantos')
    .delete()
    .eq('id', datos.data.filaId)
    .eq('cancionero_id', c.id)
    .select('id')
  if (error) return { ok: false, error: 'No pudimos quitar el canto.' }
  if (!data?.length) return { ok: false, error: 'Ese canto ya no está en el cancionero.' }

  await escribirOrden(c.cantos.filter((f) => f.id !== datos.data.filaId).map((f) => f.id))
  await tocar(c.id)
  revalidar(c.id)
  return { ok: true }
}

export async function moverEnCancionero(raw: unknown): Promise<Resultado> {
  const datos = z
    .object({ id: Id, filaId: Id, delta: z.union([z.literal(-1), z.literal(1)]) })
    .safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const c = await cancioneroMio(datos.data.id, ctx.usuarioId)
  if (!c) return { ok: false, error: SIN_ACCESO }

  const ids = c.cantos.map((f) => f.id)
  const nuevo = mover(ids, datos.data.filaId, datos.data.delta)
  if (nuevo === ids) return { ok: true } // ya está en la punta
  await escribirOrden(nuevo)
  await tocar(c.id)
  revalidar(c.id)
  return { ok: true }
}

export async function fijarTonoEnCancionero(raw: unknown): Promise<Resultado> {
  const datos = z
    .object({ id: Id, filaId: Id, transposicion: z.number().int().min(-11).max(11).nullable() })
    .safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cancionero_cantos')
    .update({ transposicion: datos.data.transposicion })
    .eq('id', datos.data.filaId)
    .eq('cancionero_id', datos.data.id)
    .select('id')
  if (error) return { ok: false, error: 'No pudimos fijar el tono.' }
  if (!data?.length) return { ok: false, error: SIN_ACCESO }
  await tocar(datos.data.id)
  revalidar(datos.data.id)
  return { ok: true }
}

export async function ponerRotulo(raw: unknown): Promise<Resultado> {
  const datos = z
    .object({
      id: Id,
      filaId: Id,
      rotulo: z.string().trim().max(ROTULO_MAX, `El rótulo puede tener hasta ${ROTULO_MAX} letras.`),
    })
    .safeParse(raw)
  if (!datos.success) return { ok: false, error: primerError(datos.error) }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cancionero_cantos')
    .update({ rotulo: datos.data.rotulo || null })
    .eq('id', datos.data.filaId)
    .eq('cancionero_id', datos.data.id)
    .select('id')
  if (error) return { ok: false, error: 'No pudimos guardar el rótulo.' }
  if (!data?.length) return { ok: false, error: SIN_ACCESO }
  await tocar(datos.data.id)
  revalidar(datos.data.id)
  return { ok: true }
}

// -----------------------------------------------------------------------------
// Compartir
// -----------------------------------------------------------------------------

export async function compartirConCoro(raw: unknown): Promise<Resultado> {
  const datos = z.object({ id: Id, compartido: z.boolean() }).safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cancioneros')
    .update({ compartido_coro: datos.data.compartido, updated_at: new Date().toISOString() })
    .eq('id', datos.data.id)
    .select('id')
  if (error) return { ok: false, error: 'No pudimos guardar el cambio.' }
  if (!data?.length) return { ok: false, error: SIN_ACCESO }
  revalidar(datos.data.id)
  return { ok: true }
}

export async function compartirConPersona(raw: unknown): Promise<Resultado> {
  const datos = z.object({ id: Id, perfilId: Id, compartido: z.boolean() }).safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx
  if (datos.data.perfilId === ctx.usuarioId) return { ok: false, error: 'Ya es tuyo.' }

  const supabase = await createClient()
  if (datos.data.compartido) {
    const { error } = await supabase
      .from('cancionero_compartido')
      .upsert(
        { cancionero_id: datos.data.id, perfil_id: datos.data.perfilId },
        { onConflict: 'cancionero_id,perfil_id', ignoreDuplicates: true }
      )
    // La política rechaza si el cancionero no es mío o la persona no es de mi coro.
    if (error) return { ok: false, error: 'Solo puedes compartirlo con personas de tu coro.' }
  } else {
    const { error } = await supabase
      .from('cancionero_compartido')
      .delete()
      .eq('cancionero_id', datos.data.id)
      .eq('perfil_id', datos.data.perfilId)
    if (error) return { ok: false, error: 'No pudimos guardar el cambio.' }
  }
  revalidar(datos.data.id)
  return { ok: true }
}

export async function activarEnlace(
  raw: unknown
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const datos = z.object({ id: Id }).safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  // Siempre aleatorio y del servidor (repo público): nunca un id ni datos personales.
  const token = randomBytes(16).toString('base64url')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cancioneros')
    .update({ token_publico: token, updated_at: new Date().toISOString() })
    .eq('id', datos.data.id)
    .select('id')
  if (error) return { ok: false, error: 'No pudimos activar el enlace.' }
  if (!data?.length) return { ok: false, error: SIN_ACCESO }
  revalidar(datos.data.id)
  return { ok: true, token }
}

export async function revocarEnlace(raw: unknown): Promise<Resultado> {
  const datos = z.object({ id: Id }).safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('armar_cancionero')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cancioneros')
    .update({ token_publico: null, updated_at: new Date().toISOString() })
    .eq('id', datos.data.id)
    .select('id')
  if (error) return { ok: false, error: 'No pudimos apagar el enlace.' }
  if (!data?.length) return { ok: false, error: SIN_ACCESO }
  revalidar(datos.data.id)
  return { ok: true }
}

/** El director saca del coro un cancionero ajeno. No lo borra ni lo edita. */
export async function dejarDeCompartir(raw: unknown): Promise<Resultado> {
  const datos = z.object({ id: Id }).safeParse(raw)
  if (!datos.success) return { ok: false, error: 'Revisa los datos.' }
  const ctx = await exigir('moderar_cancionero', 'Solo el director puede sacar un cancionero del coro.')
  if (!ctx.ok) return ctx

  const supabase = await createClient()
  const { error } = await supabase.rpc('dejar_de_compartir_cancionero', { p: datos.data.id })
  if (error) return { ok: false, error: 'Solo el director de este coro puede sacarlo del coro.' }
  revalidar(datos.data.id)
  return { ok: true }
}
