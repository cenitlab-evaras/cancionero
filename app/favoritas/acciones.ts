'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { obtenerCanto } from '@/lib/datos/repertorio'

/**
 * Ancla o suelta una favorita personal (2026-11-25).
 *
 * La action valida forma y visibilidad antes de escribir; la RLS vuelve a
 * decidir: la política de `insert` exige que el canto sea visible, así que un
 * canto de otro coro se rechaza en la base aunque la pantalla lo ofreciera.
 *
 * El anclaje usa ON CONFLICT DO NOTHING (`ignoreDuplicates`): la tabla no tiene
 * política de `update` a propósito, y un upsert normal la exigiría. Un doble
 * toque no duplica.
 */

const Entrada = z.object({
  cantoId: z.string().uuid(),
  anclar: z.boolean(),
})

export async function anclarFavorito(
  cantoId: string,
  anclar: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  const entrada = Entrada.parse({ cantoId, anclar })

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'leer_canto')) {
    return { ok: false, error: 'No tienes acceso a este canto.' }
  }

  const supabase = await createClient()

  if (entrada.anclar) {
    const canto = await obtenerCanto(entrada.cantoId)
    if (!canto) return { ok: false, error: 'No tienes acceso a ese canto.' }

    const { error } = await supabase.from('canto_favorito').upsert(
      { perfil_id: sesion.usuarioId, canto_id: entrada.cantoId },
      { onConflict: 'perfil_id,canto_id', ignoreDuplicates: true }
    )
    if (error) return { ok: false, error: 'No se guardó la favorita. Revisa tu conexión.' }
  } else {
    const { error } = await supabase
      .from('canto_favorito')
      .delete()
      .eq('perfil_id', sesion.usuarioId)
      .eq('canto_id', entrada.cantoId)
    if (error) return { ok: false, error: 'No se pudo soltar la favorita. Revisa tu conexión.' }
  }

  revalidatePath('/favoritas')
  revalidatePath('/')
  return { ok: true }
}
