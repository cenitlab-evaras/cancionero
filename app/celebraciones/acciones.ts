'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'

/**
 * Celebraciones de un canto (2026-12-24). Cualquiera del coro sugiere; el
 * director marca directo, aprueba o descarta. La RLS vuelve a decidir.
 */
type Resultado = { ok: true } | { ok: false; error: string }

const Entrada = z.object({
  cantoId: z.string().uuid(),
  celebracion: z.string().regex(/^[a-z_]{2,30}$/),
})

function refrescar(cantoId: string) {
  revalidatePath(`/repertorio/${cantoId}`)
  revalidatePath('/sugerencias')
  revalidatePath('/repertorio')
}

export async function sugerirCelebracion(raw: unknown, sugerir: boolean): Promise<Resultado> {
  const e = Entrada.safeParse(raw)
  if (!e.success) return { ok: false, error: 'Revisa los datos.' }
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'sugerir_celebracion')) return { ok: false, error: 'No perteneces a este coro.' }

  const supabase = await createClient()
  // El coro sale del CANTO, leído con la RLS: si no sale, no hay acceso.
  const { data: canto } = await supabase.from('cantos').select('coro_id').eq('id', e.data.cantoId).maybeSingle()
  if (!canto) return { ok: false, error: 'No tienes acceso a este canto.' }

  const { error } = sugerir
    ? await supabase.from('sugerencia_celebracion').upsert(
        { canto_id: e.data.cantoId, celebracion: e.data.celebracion, coro_id: canto.coro_id, perfil_id: sesion.usuarioId },
        { onConflict: 'perfil_id,canto_id,celebracion', ignoreDuplicates: true }
      )
    : await supabase
        .from('sugerencia_celebracion')
        .delete()
        .eq('canto_id', e.data.cantoId)
        .eq('celebracion', e.data.celebracion)
        .eq('perfil_id', sesion.usuarioId)
  if (error) return { ok: false, error: 'No pudimos guardar tu sugerencia.' }
  refrescar(e.data.cantoId)
  return { ok: true }
}

export async function marcarCelebracion(raw: unknown, marcar: boolean): Promise<Resultado> {
  const e = Entrada.safeParse(raw)
  if (!e.success) return { ok: false, error: 'Revisa los datos.' }
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'marcar_celebracion')) {
    return { ok: false, error: 'Solo el director marca las celebraciones de un canto.' }
  }
  const supabase = await createClient()
  if (marcar) {
    // Marcar = aprobar: también limpia las sugerencias de ese canto.
    const { error } = await supabase.rpc('aprobar_celebracion', { p_canto: e.data.cantoId, p_celebracion: e.data.celebracion })
    if (error) return { ok: false, error: 'No pudimos marcar el canto.' }
  } else {
    const { data, error } = await supabase
      .from('canto_celebracion')
      .delete()
      .eq('canto_id', e.data.cantoId)
      .eq('celebracion', e.data.celebracion)
      .select('canto_id')
    if (error || !data?.length) return { ok: false, error: 'No pudimos quitar la marca.' }
  }
  refrescar(e.data.cantoId)
  return { ok: true }
}

export async function descartarSugerenciaCelebracion(raw: unknown): Promise<Resultado> {
  const e = Entrada.safeParse(raw)
  if (!e.success) return { ok: false, error: 'Revisa los datos.' }
  const sesion = await obtenerSesion()
  if (!sesion || !puede(sesion.sujeto, 'marcar_celebracion')) {
    return { ok: false, error: 'Solo el director descarta sugerencias.' }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from('sugerencia_celebracion')
    .delete()
    .eq('canto_id', e.data.cantoId)
    .eq('celebracion', e.data.celebracion)
  if (error) return { ok: false, error: 'No pudimos descartarla.' }
  refrescar(e.data.cantoId)
  return { ok: true }
}
