import { normalizarSemitonos, transponerAcorde } from './transponer.ts'

/**
 * La cejilla (el capo) de un canto (2026-12-25).
 *
 * La pone quien dirige, en `cantos.cejilla` (0 = sin cejilla, 1–7 = traste).
 * Con cejilla c y la transposición n de la persona —o la que fijó el director
 * en la misa— la pantalla muestra los acordes como se TOCAN:
 *
 *     transponer(cifrado, n − c)
 *
 * y el tono que SUENA sigue siendo el de n: la cejilla sube c semitonos lo
 * que la mano toca. Básico y diagramas componen encima, igual que siempre:
 * `basico(transponer(cifrado, n − c))`, `acordesDeCanto(…)`.
 */

export const CEJILLA_MAXIMA = 7

export function esCejilla(valor: unknown): valor is number {
  return Number.isInteger(valor) && (valor as number) >= 0 && (valor as number) <= CEJILLA_MAXIMA
}

/**
 * Los semitonos con que se dibuja el cifrado: n − c, normalizado a −11…11
 * (con n = −11 y c = 7 serían −18, que es lo mismo que −6, y la acción de
 * «Corregir este acorde» solo acepta −11…11). Sin cejilla devuelve n tal cual.
 */
export function semitonosQueSeTocan(transposicion: number, cejilla: number): number {
  if (!cejilla) return transposicion
  return normalizarSemitonos(transposicion - cejilla)
}

/** El tono que se toca con la cejilla puesta, dado el que suena: `A` con cejilla 2 → `G`. */
export function tonoQueSeToca(tonoQueSuena: string, cejilla: number): string {
  return cejilla ? transponerAcorde(tonoQueSuena, -cejilla) : tonoQueSuena
}

/**
 * «Cejilla 2 · tocas G, suena A»: lo que se lee en el desplegable del tono.
 * Sin cejilla, `null` (no se dice nada). Sin tonalidad conocida, «Cejilla 2».
 * Los nombres entran ya nombrados (americana o Do-Re-Mi): este motor no elige
 * la notación.
 */
export function textoCejilla(p: {
  cejilla: number
  tocas: string | null
  suena: string | null
}): string | null {
  if (!p.cejilla) return null
  const base = `Cejilla ${p.cejilla}`
  return p.tocas && p.suena ? `${base} · tocas ${p.tocas}, suena ${p.suena}` : base
}

/** Las opciones del selector del formulario: «Sin cejilla», «Traste 1»… «Traste 7». */
export const OPCIONES_CEJILLA: { valor: number; etiqueta: string }[] = Array.from(
  { length: CEJILLA_MAXIMA + 1 },
  (_, valor) => ({ valor, etiqueta: valor === 0 ? 'Sin cejilla' : `Traste ${valor}` })
)
