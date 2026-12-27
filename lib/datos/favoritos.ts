import { createClient } from '@/lib/supabase/server'

/**
 * Las favoritas personales de esta persona en el coro activo (2026-11-25).
 *
 * La fila no lleva `coro_id`: la favorita es del canto, y la lista se filtra
 * por lo visible en el coro activo. Cambiar de coro no borra nada; los cantos
 * de otro coro simplemente no salen. Los archivados tampoco: no están en
 * circulación.
 *
 * La RLS ya limita las filas a las propias; el filtro por coro lo pide la
 * consulta para no traer los de otros coros y descartarlos después.
 */
export type Favorito = { id: string; titulo: string; autor: string | null }

export async function favoritosDelCoro(coroId: string): Promise<Favorito[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('canto_favorito')
    .select('cantos!inner(id, titulo, autores(nombre), estado, coro_id)')
    .eq('cantos.coro_id', coroId)
    .neq('cantos.estado', 'archivado')
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data ?? []).flatMap((fila) => {
    const canto = fila.cantos as unknown as {
      id: string
      titulo: string
      autores: { nombre: string } | null
    } | null
    if (!canto) return []
    return [{ id: canto.id, titulo: canto.titulo, autor: canto.autores?.nombre ?? null }]
  })
}

/** Si este canto es favorito de quien mira (la RLS ya limita a las filas propias). */
export async function esFavorito(cantoId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase.from('canto_favorito').select('canto_id').eq('canto_id', cantoId).maybeSingle()
  return !!data
}

/**
 * Los ids de los cantos favoritos de quien mira (2026-12-27): para el corazón
 * de la lista del repertorio. La RLS ya limita a las filas propias.
 */
export async function idsFavoritos(): Promise<Set<string>> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('canto_favorito').select('canto_id')
  if (error) throw error
  return new Set((data ?? []).map((f) => f.canto_id as string))
}
