import { createClient } from '@/lib/supabase/server'
import { repertorioConHistorial } from '@/lib/datos/historial'
import { misasDelCoro, obtenerMisa } from '@/lib/datos/misas'
import { misaDeInicio } from '@/lib/motores/agenda'
import { favoritosDelCoro } from '@/lib/datos/favoritos'
import { validarReceta, type Receta } from '@/lib/motores/widget-receta'
import type { Fuentes } from '@/lib/motores/widget-datos'
import { traerLecturasDeIglesia } from '@/lib/datos/lecturas-iglesia'
import { hoyISO } from '@/lib/datos/historial'

/**
 * Las lecturas del día cambian una vez al día: se guardan en memoria del
 * proceso por fecha para no pedirle la página a Eucaristía Diaria en cada
 * apertura de Hoy. Un fallo se recuerda solo 10 minutos.
 */
const lecturasPorFecha = new Map<string, { valor: Fuentes['lecturas']; hasta: number }>()

async function lecturasDeHoy(): Promise<Fuentes['lecturas']> {
  const fecha = hoyISO()
  const guardada = lecturasPorFecha.get(fecha)
  if (guardada && guardada.hasta > Date.now()) return guardada.valor
  const r = await traerLecturasDeIglesia(fecha)
  const valor = r.ok ? { partes: r.partes, url: r.url } : null
  lecturasPorFecha.clear()
  lecturasPorFecha.set(fecha, { valor, hasta: Date.now() + (valor ? 6 * 3600_000 : 600_000) })
  return valor
}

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
export async function fuentesParaWidgets(
  coroId: string,
  recetas: Receta[],
  usuarioId: string
): Promise<Fuentes> {
  const pide = new Set(recetas.map((r) => r.fuente))
  const supabase = await createClient()

  // Las misas las piden tres fuentes: se leen una sola vez.
  const pideMisas = pide.has('misas') || pide.has('proxima_misa') || pide.has('inscripciones')
  const listaMisas = pideMisas ? misasDelCoro(coroId) : Promise.resolve([])

  const [cantos, misas, favoritas, lecturas, proximaMisa, inscripciones, celebracion] = await Promise.all([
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
      ? listaMisas.then((ms) =>
          ms.map((m) => ({ id: m.id, nombre: m.nombre, fecha: m.fecha, cantidadCantos: m.cantidadCantos }))
        )
      : Promise.resolve([]),
    pide.has('favoritas')
      ? favoritosDelCoro(coroId).then((fs) => fs.map((f) => ({ id: f.id, titulo: f.titulo })))
      : Promise.resolve([]),
    pide.has('lecturas') ? lecturasDeHoy().catch(() => null) : Promise.resolve(null),
    pide.has('proxima_misa')
      ? listaMisas.then(async (ms) => {
          const resumen = misaDeInicio(ms, hoyISO())
          const m = resumen ? await obtenerMisa(resumen.id) : null
          if (!m) return null
          return {
            id: m.id,
            nombre: m.nombre,
            fecha: m.fecha,
            cantos: m.cantos.map((c) => ({
              filaId: c.id,
              titulo: c.titulo,
              momento: c.momentoNombre,
              momentoOrden: c.momentoOrden,
              orden: c.orden,
            })),
          }
        })
      : Promise.resolve(null),
    pide.has('inscripciones')
      ? listaMisas.then((ms) =>
          ms.map((m) => ({
            id: m.id,
            nombre: m.nombre,
            fecha: m.fecha,
            anotado: m.quienes.some((q) => q.perfilId === usuarioId),
          }))
        )
      : Promise.resolve([]),
    pide.has('celebracion') ? cantosDeCelebracion(coroId).catch(() => []) : Promise.resolve([]),
  ])

  return { cantos, misas, favoritas, lecturas, proximaMisa, inscripciones, celebracion }
}

/** Los cantos marcados del coro (no archivados) con sus momentos. */
async function cantosDeCelebracion(coroId: string): Promise<Fuentes['celebracion']> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('canto_celebracion')
    .select('canto_id, celebracion, cantos!inner(titulo, estado, canto_momentos(momentos_liturgicos(nombre, orden)))')
    .eq('coro_id', coroId)
    .neq('cantos.estado', 'archivado')
  if (error) throw error
  return ((data ?? []) as unknown as {
    canto_id: string
    celebracion: string
    cantos: { titulo: string; canto_momentos: { momentos_liturgicos: { nombre: string; orden: number } | null }[] }
  }[]).map((f) => ({
    cantoId: f.canto_id,
    titulo: f.cantos.titulo,
    celebracion: f.celebracion,
    momentos: f.cantos.canto_momentos.flatMap((m) => (m.momentos_liturgicos ? [m.momentos_liturgicos] : [])),
  }))
}
