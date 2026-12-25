/**
 * Celebraciones (Matrimonio, Bautizo) — 2026-12-24.
 * Diseño: docs/superpowers/specs/2026-12-24-celebraciones-design.md
 * Puro: sin base, sin red, sin reloj.
 */

type Ofrecible = { id: string; titulo: string; momentoId: string; momentoNombre: string; momentoOrden: number }

export type MomentoConCelebracion = { id: string; nombre: string; orden: number; celebracion: string | null }

/**
 * Los momentos que ofrece una celebración: los de toda misa más los propios de
 * su tipo, en orden. Una misa de siempre (`tipo` nulo) no ve los propios. Una
 * celebración libre (el ensayo, 2026-12-25) no tiene momentos fijos: ve solo
 * los suyos, que son uno.
 */
export function momentosDeMisa<M extends MomentoConCelebracion>(momentos: M[], tipo: string | null, libre = false): M[] {
  return momentos
    .filter((m) => (tipo !== null && m.celebracion === tipo) || (!libre && m.celebracion === null))
    .sort((a, b) => a.orden - b.orden)
}

/**
 * En una celebración libre cualquier canto del repertorio vale: cada canto se
 * ofrece una sola vez, en el único momento que tiene, por título.
 */
export function ofrecerEnLibre<C extends Ofrecible>(
  disponibles: C[],
  momento: { id: string; nombre: string; orden: number } | undefined
): C[] {
  if (!momento) return []
  const unicos = new Map<string, C>()
  for (const c of disponibles) if (!unicos.has(c.id)) unicos.set(c.id, c)
  return [...unicos.values()]
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'))
    .map((c) => ({ ...c, momentoId: momento.id, momentoNombre: momento.nombre, momentoOrden: momento.orden }))
}

/** El tipo para mostrar: sin tipo es una misa de siempre. El código es el nombre en minúsculas. */
export function nombreDeTipo(codigo: string | null): string {
  if (!codigo) return 'Misa'
  return codigo.charAt(0).toUpperCase() + codigo.slice(1).replace(/_/g, ' ')
}

/** Los marcados para la celebración primero; dentro de cada grupo, el orden que traían. */
export function ordenarParaCelebracion<C extends { cantoId: string }>(cantos: C[], marcados: Set<string>): C[] {
  return [...cantos.filter((c) => marcados.has(c.cantoId)), ...cantos.filter((c) => !marcados.has(c.cantoId))]
}

/**
 * Un momento propio (Entrada de los novios…) casi nunca está en la ficha de un
 * canto: sin esto, el armador no lo mostraría. Los cantos marcados para la
 * celebración se ofrecen también en cada momento propio, sin duplicar el que
 * ya lo tenía. Lo demás conserva su orden; todo queda en orden litúrgico.
 */
export function ofrecerEnMomentosPropios<C extends Ofrecible>(
  disponibles: C[],
  propios: { id: string; nombre: string; orden: number }[],
  marcados: Set<string>
): C[] {
  const ya = new Set(disponibles.map((c) => `${c.id}|${c.momentoId}`))
  const unicos = new Map<string, C>()
  for (const c of disponibles) if (marcados.has(c.id) && !unicos.has(c.id)) unicos.set(c.id, c)
  const base = [...unicos.values()].sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'))
  const nuevos = propios.flatMap((m) =>
    base
      .filter((c) => !ya.has(`${c.id}|${m.id}`))
      .map((c) => ({ ...c, momentoId: m.id, momentoNombre: m.nombre, momentoOrden: m.orden }))
  )
  return [...disponibles, ...nuevos].sort((a, b) => a.momentoOrden - b.momentoOrden)
}

export type SugerenciaCelebracion = {
  cantoId: string
  titulo: string
  celebracion: string
  perfilId: string
  nombre: string | null
}

export type PendienteDeCelebracion = {
  cantoId: string
  titulo: string
  celebracion: string
  cuantos: number
  quienes: string[]
}

/** Agrupa por canto+celebración y cuenta personas distintas; lo más pedido primero. */
export function pendientesDeCelebracion(sugerencias: SugerenciaCelebracion[]): PendienteDeCelebracion[] {
  const grupos = new Map<string, PendienteDeCelebracion & { perfiles: Set<string> }>()
  for (const s of sugerencias) {
    const clave = `${s.cantoId}|${s.celebracion}`
    const g = grupos.get(clave) ?? {
      cantoId: s.cantoId,
      titulo: s.titulo,
      celebracion: s.celebracion,
      cuantos: 0,
      quienes: [],
      perfiles: new Set<string>(),
    }
    if (!g.perfiles.has(s.perfilId)) {
      g.perfiles.add(s.perfilId)
      g.cuantos++
      if (s.nombre) g.quienes.push(s.nombre)
    }
    grupos.set(clave, g)
  }
  return [...grupos.values()]
    .map(({ cantoId, titulo, celebracion, cuantos, quienes }) => ({ cantoId, titulo, celebracion, cuantos, quienes }))
    .sort((a, b) => b.cuantos - a.cuantos || a.titulo.localeCompare(b.titulo))
}
