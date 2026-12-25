/**
 * Lista larga que se pinta por tramos (Buscar, 2026-12-25).
 *
 * Pintar ~520 filas de una vez pesaba 1,4 MB de HTML y hacía lenta la pantalla
 * en el teléfono. Se pintan TOPE_INICIAL_LISTA y se suman PASO_LISTA al bajar.
 * El tope se recuerda por URL para que el ← del navegador vuelva a la misma fila.
 */
export const TOPE_INICIAL_LISTA = 60
export const PASO_LISTA = 120

export function siguienteTope(actual: number, total: number): number {
  return Math.min(total, actual + PASO_LISTA)
}

export function topeRecordado(guardado: string | null, total: number): number {
  const n = Number(guardado)
  const base = Number.isInteger(n) && n > TOPE_INICIAL_LISTA ? n : TOPE_INICIAL_LISTA
  return Math.min(total, base)
}
