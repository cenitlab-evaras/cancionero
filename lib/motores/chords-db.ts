/**
 * El puente con chords-db (2026-12-25): cómo se llama un acorde allá y cómo se
 * escribe una de sus posiciones acá.
 *
 * chords-db (https://github.com/tombatossals/chords-db, MIT, © 2016 David
 * Rubert) trae 12 claves × ~86 sufijos de guitarra, cada uno con varias
 * posiciones. Nombra distinto que el coro: la raíz va en bemol para Eb, Ab y
 * Bb, el mayor se llama `major`, el `7M` del cancionero es `maj7`, y los bajos
 * van como sufijo (`/F#`, `m/G`). Este motor traduce, y nada más.
 *
 * Sin imports a propósito: lo usa también `scripts/generar-digitaciones-chords-db.ts`,
 * que corre con el type-stripping de Node, y así no arrastra la resolución de
 * módulos del bundler.
 */

/** Las doce claves de chords-db, en orden cromático desde C. */
export const CLAVES_CHORDS_DB = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
] as const

/** Las mismas doce en sostenidos: lo que emite `transponer`. */
const SOSTENIDOS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
/** La otra grafía de las cinco notas alteradas, para buscar un bajo. */
const BEMOLES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

const INDICE: Record<string, number> = {
  C: 0, 'B#': 0, 'C#': 1, Db: 1, Csharp: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4,
  F: 5, 'E#': 5, 'F#': 6, Gb: 6, Fsharp: 6, G: 7, 'G#': 8, Ab: 8, A: 9,
  'A#': 10, Bb: 10, B: 11, Cb: 11,
}

/** Semitonos desde C (0–11), o `null` si no es una nota. */
export function indiceDeNota(nota: string): number | null {
  return INDICE[nota] ?? null
}

/** `D#` → `Eb`, `Bb` → `Bb`, `Csharp` (nombre del objeto en guitar.json) → `C#`. */
export function claveChordsDb(nota: string): string | null {
  const i = INDICE[nota]
  return i === undefined ? null : CLAVES_CHORDS_DB[i]
}

/** La clave de chords-db en la grafía de la app: `Eb` → `D#`. */
export function claveEnSostenidos(clave: string): string | null {
  const i = INDICE[clave]
  return i === undefined ? null : SOSTENIDOS[i]
}

/**
 * Sufijo del coro → sufijo de chords-db. Lo que no está en la tabla pasa tal
 * cual (`add11`, `13`, `7b9` ya se llaman igual), y es el catálogo el que dice
 * si existe. Se compara sin espacios ni paréntesis: `7(9)`, `m7(b5)`.
 */
const SUFIJOS: Record<string, string> = {
  '': 'major',
  M: 'major',
  maj: 'major',
  m: 'minor',
  min: 'minor',
  '-': 'minor',
  '7M': 'maj7',
  M7: 'maj7',
  maj7: 'maj7',
  Maj7: 'maj7',
  '4': 'sus4',
  sus: 'sus4',
  sus4: 'sus4',
  '2': 'sus2',
  sus2: 'sus2',
  '°': 'dim',
  'º': 'dim',
  o: 'dim',
  dim: 'dim',
  '°7': 'dim7',
  'º7': 'dim7',
  o7: 'dim7',
  dim7: 'dim7',
  'ø': 'm7b5',
  'ø7': 'm7b5',
  m7b5: 'm7b5',
  'm7-5': 'm7b5',
  '+': 'aug',
  '5+': 'aug',
  '#5': 'aug',
  aug: 'aug',
  '74': '7sus4',
  '7sus': '7sus4',
  '7sus4': '7sus4',
  '79': '9',
  '7M9': 'maj9',
  maj9: 'maj9',
  'm79': 'm9',
  '7+5': 'aug7',
  '7#5': 'aug7',
  m7M: 'mmaj7',
  mM7: 'mmaj7',
  mmaj7: 'mmaj7',
  madd9: 'madd9',
  madd2: 'madd9',
  add2: 'add9',
  '6/9': '69',
  'm6/9': 'm69',
}

export function sufijoChordsDb(sufijo: string): string {
  const limpio = sufijo.replace(/[\s()]/g, '')
  return SUFIJOS[limpio] ?? limpio
}

export type Ubicacion = { clave: string; sufijo: string }

const ACORDE = /^([A-G][#b]?)(.*)$/

/**
 * Dónde buscar un acorde del cifrado en chords-db. `existe` es el catálogo
 * que se consulta: hace falta para el bajo, que chords-db escribe a veces en
 * sostenido (`/F#`) y a veces en bemol (`/Eb`) — se prueban las dos grafías.
 *
 * `D/F#` → `{ D, '/F#' }` · `Am/G` → `{ A, 'm/G' }` · `G#m` → `{ Ab, minor }`.
 * `null` si el nombre no se entiende o la combinación no existe.
 */
export function ubicarEnChordsDb(
  acorde: string,
  existe: (clave: string, sufijo: string) => boolean
): Ubicacion | null {
  let nombre = acorde.trim()
  // `6/9` no es un bajo: se aparta antes de cortar por la barra.
  nombre = nombre.replace(/6\/9/, '69')

  const barra = nombre.indexOf('/')
  const cuerpo = barra < 0 ? nombre : nombre.slice(0, barra)
  const bajo = barra < 0 ? null : nombre.slice(barra + 1)

  const m = ACORDE.exec(cuerpo)
  if (!m) return null
  const clave = claveChordsDb(m[1])
  if (!clave) return null
  const sufijo = sufijoChordsDb(m[2])

  if (bajo === null) return existe(clave, sufijo) ? { clave, sufijo } : null

  const iBajo = INDICE[bajo]
  if (iBajo === undefined) return null
  // El mayor con bajo es `/F#`, no `major/F#`; el menor, `m/G`.
  const base = sufijo === 'major' ? '' : sufijo === 'minor' ? 'm' : sufijo
  for (const grafia of new Set([SOSTENIDOS[iBajo], BEMOLES[iBajo]])) {
    const conBajo = `${base}/${grafia}`
    if (existe(clave, conBajo)) return { clave, sufijo: conBajo }
  }
  return null
}

/** Una posición tal como la trae guitar.json. */
export type PosicionChordsDb = {
  frets: number[]
  fingers?: number[]
  barres?: number[]
  baseFret: number
  capo?: boolean
}

export type Cejilla = { traste: number; desde: number; hasta: number }

export type DigitacionConvertida = { cuerdas: string; cejilla?: Cejilla }

/**
 * Escribe las cuerdas en la notación de la app: un carácter por cuerda
 * (`x32010`) mientras todo quepa en un dígito; con un traste 10 o más, separadas
 * por guiones (`x-0-7-7-10-9`) para que `110` no se lea como uno-uno-cero.
 */
export function escribirCuerdas(trastes: (number | null)[]): string {
  const partes = trastes.map((t) => (t === null ? 'x' : String(t)))
  return trastes.some((t) => t !== null && t >= 10) ? partes.join('-') : partes.join('')
}

/** La inversa de `escribirCuerdas`. */
export function leerCuerdas(cuerdas: string): (number | null)[] {
  const partes = cuerdas.includes('-') ? cuerdas.split('-') : [...cuerdas]
  return partes.map((c) => (c === 'x' || c === 'X' ? null : Number(c)))
}

/**
 * Una posición de chords-db en trastes ABSOLUTOS y con una sola cejilla.
 *
 * chords-db guarda los trastes relativos a `baseFret`; acá se suman. La cejilla
 * se dibuja solo si es tocable tal como se pinta: el tramo de cuerdas seguidas
 * que termina en la última que pisa ese traste, sin mudas ni al aire en el
 * medio (chords-db marca a veces como `barre` un pulgar sobre la 6ª con la 5ª
 * muda). Si quedan menos de dos cuerdas en el traste, no hay cejilla: los
 * puntos ya dicen lo mismo. Con dos cejillas, va la más grave; la otra queda
 * en sus puntos.
 */
export function convertirPosicion(p: PosicionChordsDb): DigitacionConvertida {
  const trastes = p.frets.map((f) => (f < 0 ? null : f === 0 ? 0 : f + p.baseFret - 1))

  let cejilla: Cejilla | undefined
  for (const relativo of [...(p.barres ?? [])].sort((a, b) => a - b)) {
    const ultima = p.frets.lastIndexOf(relativo)
    if (ultima < 0) continue
    let desde = ultima
    while (desde > 0 && p.frets[desde - 1] >= relativo) desde--
    while (p.frets[desde] !== relativo) desde++
    const enElTraste = p.frets.slice(desde, ultima + 1).filter((f) => f === relativo).length
    if (enElTraste < 2) continue
    cejilla = { traste: relativo + p.baseFret - 1, desde, hasta: ultima }
    break
  }

  return cejilla ? { cuerdas: escribirCuerdas(trastes), cejilla } : { cuerdas: escribirCuerdas(trastes) }
}
