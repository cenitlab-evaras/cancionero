import { createClient } from '@/lib/supabase/server'
import { pendientesDeCelebracion, type PendienteDeCelebracion } from '@/lib/motores/celebraciones'

/**
 * Celebraciones (2026-12-24): el catálogo, las marcas aprobadas del coro y las
 * sugerencias. La RLS decide qué sale: las sugerencias ajenas solo las ve el
 * director.
 */
export type Celebracion = { codigo: string; nombre: string; libre?: boolean }

/** Las que se marcan en un canto (Matrimonio, Bautizo), en su orden. Las libres (Ensayo) no. */
export async function catalogoDeCelebraciones(): Promise<Celebracion[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('celebraciones').select('codigo, nombre').eq('libre', false).order('orden')
  if (error) throw error
  return (data ?? []) as Celebracion[]
}

export async function celebracionesDelCoro(coroId: string): Promise<{
  catalogo: Celebracion[]
  marcas: { cantoId: string; celebracion: string }[]
}> {
  const supabase = await createClient()
  const [{ data: catalogo, error: e1 }, { data: marcas, error: e2 }] = await Promise.all([
    supabase.from('celebraciones').select('codigo, nombre, libre').order('orden'),
    supabase.from('canto_celebracion').select('canto_id, celebracion').eq('coro_id', coroId),
  ])
  if (e1) throw e1
  if (e2) throw e2
  return {
    catalogo: (catalogo ?? []) as Celebracion[],
    marcas: (marcas ?? []).map((m) => ({ cantoId: m.canto_id as string, celebracion: m.celebracion as string })),
  }
}

/** Lo de un canto: sus marcas y lo que yo ya sugerí. */
export async function celebracionesDelCanto(
  cantoId: string,
  usuarioId: string
): Promise<{ catalogo: Celebracion[]; marcadas: string[]; sugeridas: string[] }> {
  const supabase = await createClient()
  const [{ data: catalogo }, { data: marcas }, { data: mias }] = await Promise.all([
    supabase.from('celebraciones').select('codigo, nombre').eq('libre', false).order('orden'),
    supabase.from('canto_celebracion').select('celebracion').eq('canto_id', cantoId),
    supabase.from('sugerencia_celebracion').select('celebracion').eq('canto_id', cantoId).eq('perfil_id', usuarioId),
  ])
  return {
    catalogo: (catalogo ?? []) as Celebracion[],
    marcadas: (marcas ?? []).map((m) => m.celebracion as string),
    sugeridas: (mias ?? []).map((m) => m.celebracion as string),
  }
}

/** Para el director: las sugerencias pendientes, agrupadas y contadas. */
export async function sugerenciasDeCelebracion(coroId: string): Promise<(PendienteDeCelebracion & { nombre: string })[]> {
  const supabase = await createClient()
  const [{ data, error }, { data: catalogo }] = await Promise.all([
    supabase
      .from('sugerencia_celebracion')
      .select('canto_id, celebracion, perfil_id, cantos(titulo), perfiles(nombre)')
      .eq('coro_id', coroId),
    supabase.from('celebraciones').select('codigo, nombre'),
  ])
  if (error) throw error
  const nombreDe = new Map((catalogo ?? []).map((c) => [c.codigo as string, c.nombre as string]))
  const filas = (data ?? []) as unknown as {
    canto_id: string
    celebracion: string
    perfil_id: string
    cantos: { titulo: string } | null
    perfiles: { nombre: string | null } | null
  }[]
  return pendientesDeCelebracion(
    filas.map((f) => ({
      cantoId: f.canto_id,
      titulo: f.cantos?.titulo ?? '(canto)',
      celebracion: f.celebracion,
      perfilId: f.perfil_id,
      nombre: f.perfiles?.nombre ?? null,
    }))
  ).map((p) => ({ ...p, nombre: nombreDe.get(p.celebracion) ?? p.celebracion }))
}
