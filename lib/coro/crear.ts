import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Crea un coro con la sesión de quien llama: la RLS (`coros_write = es_admin()`)
 * decide. Sin 'use server': la comparten `crearCoro` y la aprobación de
 * solicitudes. La CAPACIDAD se comprueba en la acción que lo llama.
 */
export async function insertarCoro(
  supabase: SupabaseClient,
  datos: { nombre: string; parroquia?: string | null }
): Promise<{ ok: true; coroId: string } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from('coros')
    .insert({ nombre: datos.nombre, parroquia: datos.parroquia || null })
    .select('id')
    .single()

  if (error || !data) {
    const repetido = error?.code === '23505'
    return {
      ok: false,
      error: repetido ? 'Ya existe un coro con ese nombre.' : 'No pudimos crear el coro.',
    }
  }
  return { ok: true, coroId: data.id as string }
}
