import { createClient } from '@/lib/supabase/server'
import { repertorioConHistorial } from '@/lib/datos/historial'
import { misasDelCoro } from '@/lib/datos/misas'
import { favoritosDelCoro } from '@/lib/datos/favoritos'
import { validarReceta, type Receta } from '@/lib/motores/widget-receta'
import type { Fuentes } from '@/lib/motores/widget-datos'

/**
 * Widgets de Hoy (2026-12-24). La RLS decide: los propios y los compartidos
 * del coro. Una receta guardada que ya no valida (el esquema cambió) se omite.
 */
export type WidgetGuardado = {
  id: string
  receta: Receta
  compartido: boolean
  propio: boolean
}

export async function widgetsDelCoro(coroId: string, usuarioId: string): Promise<WidgetGuardado[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('widgets')
    .select('id, receta, compartido, autor_id, orden, created_at')
    .eq('coro_id', coroId)
    .order('orden', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).flatMap((f) => {
    const v = validarReceta(f.receta)
    if (!v.ok) return []
    return [{ id: f.id as string, receta: v.receta, compartido: !!f.compartido, propio: f.autor_id === usuarioId }]
  })
}

/** Los momentos del coro, para el catálogo que recibe el modelo. */
export async function momentosDelCoro(coroId: string): Promise<string[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('canto_momentos')
    .select('momentos_liturgicos(codigo), cantos!inner(coro_id)')
    .eq('cantos.coro_id', coroId)
  const codigos = new Set<string>()
  for (const f of (data ?? []) as unknown as { momentos_liturgicos: { codigo: string } | null }[]) {
    if (f.momentos_liturgicos) codigos.add(f.momentos_liturgicos.codigo)
  }
  return [...codigos].sort()
}

/** Solo lee las fuentes que piden las recetas a pintar. */
export async function fuentesParaWidgets(coroId: string, recetas: Receta[]): Promise<Fuentes> {
  const pide = new Set(recetas.map((r) => r.fuente))
  const supabase = await createClient()

  const [cantos, misas, favoritas] = await Promise.all([
    pide.has('cantos')
      ? Promise.all([
          repertorioConHistorial(coroId),
          supabase
            .from('canto_momentos')
            .select('canto_id, momentos_liturgicos(codigo), cantos!inner(coro_id)')
            .eq('cantos.coro_id', coroId),
        ]).then(([lista, { data }]) => {
          const porCanto = new Map<string, string[]>()
          for (const f of (data ?? []) as unknown as {
            canto_id: string
            momentos_liturgicos: { codigo: string } | null
          }[]) {
            if (!f.momentos_liturgicos) continue
            porCanto.set(f.canto_id, [...(porCanto.get(f.canto_id) ?? []), f.momentos_liturgicos.codigo])
          }
          return lista.map((c) => ({
            id: c.id,
            titulo: c.titulo,
            momentos: porCanto.get(c.id) ?? [],
            veces: c.historial.veces,
            ultima: c.historial.ultima,
          }))
        })
      : Promise.resolve([]),
    pide.has('misas')
      ? misasDelCoro(coroId).then((ms) =>
          ms.map((m) => ({ id: m.id, nombre: m.nombre, fecha: m.fecha, cantidadCantos: m.cantidadCantos }))
        )
      : Promise.resolve([]),
    pide.has('favoritas')
      ? favoritosDelCoro(coroId).then((fs) => fs.map((f) => ({ id: f.id, titulo: f.titulo })))
      : Promise.resolve([]),
  ])

  return { cantos, misas, favoritas }
}
