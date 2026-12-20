'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'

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
