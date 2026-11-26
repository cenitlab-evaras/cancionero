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
