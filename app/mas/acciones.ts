'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'

/**
 * Guarda la elección de modo de esta persona (2026-11-25).
 *
 * El modo es presentación, no permiso: no toca la RLS ni las capacidades. Aun
 * así la action valida la forma y la capacidad, porque una server action es
 * alcanzable por POST directo y la RLS rechazaría en silencio.
 */

const Entrada = z.object({ modo: z.enum(['simple', 'normal']) })

export async function guardarModo(
  raw: unknown
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { modo } = Entrada.parse(raw)
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'guardar_preferencia_propia')) {
    return { ok: false, error: 'Tu cuenta todavía no está habilitada.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.from('preferencias_perfil').upsert(
    { perfil_id: sesion.usuarioId, modo, updated_at: new Date().toISOString() },
    { onConflict: 'perfil_id' }
  )
  if (error) return { ok: false, error: 'No se guardó el modo. Revisa tu conexión.' }

  // Cambia la barra, la cabecera y la portada de cualquier pantalla.
  revalidatePath('/', 'layout')
  return { ok: true }
}

const EntradaTarea = z.object({ tarea: z.enum(['leer', 'tocar']) })

/**
 * Guarda la tarea de lectura del primer ingreso (2026-12-02).
 *
 * «Cantar» es letra sin acordes; «Cantar + instrumento», cifrado y tono. La tarea ES la
 * preferencia de acordes, así que se guarda en la misma columna que el
 * interruptor de la lectura: una sola fuente de verdad. La superficie queda en
 * simple, porque la diferencia está en el cifrado, no en la densidad de la app.
 */
export async function guardarTarea(
  raw: unknown
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { tarea } = EntradaTarea.parse(raw)
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'guardar_preferencia_propia')) {
    return { ok: false, error: 'Tu cuenta todavía no está habilitada.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.from('preferencias_perfil').upsert(
    {
      perfil_id: sesion.usuarioId,
      modo: 'simple',
      mostrar_acordes: tarea === 'tocar',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'perfil_id' }
  )
  if (error) return { ok: false, error: 'No se guardó tu elección. Revisa tu conexión.' }

  revalidatePath('/', 'layout')
  return { ok: true }
}

/**
 * Prende o apaga las lecturas del domingo en «Mi misa» (2026-11-25).
 *
 * Lo guardado por el director ya cuenta como publicado: esto solo decide si la
 * persona lo ve en su portada. Misma tabla y misma política que el resto de las
 * preferencias; cada uno escribe solo la suya.
 */
export async function guardarMostrarLecturas(
  prender: unknown
): Promise<{ ok: true } | { ok: false; error: string }> {
  const mostrar = z.boolean().parse(prender)
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'guardar_preferencia_propia')) {
    return { ok: false, error: 'Tu cuenta todavía no está habilitada.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.from('preferencias_perfil').upsert(
    {
      perfil_id: sesion.usuarioId,
      mostrar_lecturas: mostrar,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'perfil_id' }
  )
  if (error) return { ok: false, error: 'No se guardó la preferencia. Revisa tu conexión.' }

  revalidatePath('/', 'layout')
  return { ok: true }
}
