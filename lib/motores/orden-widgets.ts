/**
 * El orden de los widgets de Hoy en este teléfono (2026-12-24). Puro.
 *
 * El orden guardado puede estar viejo: un widget nuevo no figura (va al
 * final, en el orden del servidor) y uno quitado figura de más (se ignora).
 */
export function aplicarOrden(ids: string[], guardado: string[]): string[] {
  const presentes = new Set(ids)
  const vistos = new Set<string>()
  const primero = guardado.filter((id) => presentes.has(id) && !vistos.has(id) && vistos.add(id))
  return [...primero, ...ids.filter((id) => !vistos.has(id))]
}

/** Mueve un widget una posición (`-1` sube, `+1` baja). En el borde no hace nada. */
export function mover(ids: string[], id: string, delta: -1 | 1): string[] {
  const i = ids.indexOf(id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= ids.length) return ids
  const nuevo = [...ids]
  ;[nuevo[i], nuevo[j]] = [nuevo[j], nuevo[i]]
  return nuevo
}
