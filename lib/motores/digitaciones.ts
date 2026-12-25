import { combinarCatalogos } from './buscar-digitacion'
import chordsDb from './digitaciones-chords-db.json'

/**
 * Catálogo de digitaciones de guitarra en afinación estándar (H5 · PRD §3.2;
 * ampliado con chords-db el 2026-12-25).
 *
 * Es un DATO, no una dependencia de render ni una tabla: `C` se toca `x32010`
 * para todos los coros, hoy y siempre. No cuelga de ningún `coro_id`, así que
 * no hay nada que una política de RLS pudiera decidir. Vive versionado en
 * código, donde se revisa en el diff.
 *
 * **Notación.** De la 6ª cuerda (mi grave) a la 1ª (mi aguda): `x` cuerda muda ·
 * `0` al aire · `n` traste ABSOLUTO. Un carácter por cuerda (`x32010`) mientras
 * todo quepa en un dígito; si alguna cuerda va en el traste 10 o más, separadas
 * por guiones (`8-10-10-9-8-8`). Es la notación que un guitarrista lee y corrige
 * de un vistazo, y la ventana que dibuja el diagrama se DERIVA en
 * `buscar-digitacion.ts`. Se conservó en vez de adoptar el formato de chords-db
 * (trastes relativos a `baseFret`) porque relativo es una fábrica de errores de
 * aritmética al revisar, y porque así las 48 de abajo y las de chords-db son la
 * misma cosa.
 *
 * **Dos fuentes, un catálogo.**
 * 1. `DIGITACIONES_PROPIAS`: las 48 de siempre (12 raíces × `""`, `m`, `7`,
 *    `m7`), escritas a mano. Van PRIMERO en su acorde: son las formas que
 *    imprime cualquier cancionero de parroquia, y la primera posición de
 *    chords-db a veces no lo es (su `Cm7` es `8x888x`; el nuestro, `x35343`).
 * 2. `digitaciones-chords-db.json`: chords-db de tombatossals, MIT, © 2016
 *    David Rubert (aviso en `digitaciones-chords-db.LICENSE`), convertido por
 *    `scripts/generar-digitaciones-chords-db.ts`. 12 claves × 84 sufijos —
 *    `maj7`, `sus4`, `dim`, `add9`, `9`, acordes con bajo `/F#`, `m/G`… — con
 *    varias posiciones cada uno.
 *
 * El catálogo va por la clave y el sufijo de chords-db (`Eb` / `maj7`): el
 * nombre del coro (`D#7M`) lo traduce `lib/motores/chords-db.ts`.
 *
 * **Qué NO está:** otras afinaciones (PRD §16), los sufijos que chords-db no
 * trae (`m4`, el `9` con bajo `A9/C#`) y las familias que chords-db no tiene en
 * las doce claves (`7/G`, `sus2sus4`): descartadas por el generador para que un
 * acorde no gane ni pierda su diagrama al transponer.
 */

export type Digitacion = {
  /** Seis caracteres, de la 6ª cuerda a la 1ª. `x` muda · `0` al aire · `1`-`9` traste. */
  cuerdas: string
  /** Cejilla. `desde`/`hasta` son índices de `cuerdas` (0 = 6ª … 5 = 1ª). */
  cejilla?: { traste: number; desde: number; hasta: number }
}

/** Por clave y sufijo de chords-db: `CATALOGO.Eb.maj7` es la lista de posiciones de `D#7M`. */
export type Catalogo = Record<string, Record<string, Digitacion[]>>

/** Cejilla que cruza las seis cuerdas (formas de mi). */
const seis = (traste: number) => ({ traste, desde: 0, hasta: 5 })
/** Cejilla desde la 5ª cuerda (formas de la); la 6ª va muda. */
const cinco = (traste: number) => ({ traste, desde: 1, hasta: 5 })

export const DIGITACIONES_PROPIAS: Record<string, Digitacion> = {
  // ── Mayores ────────────────────────────────────────────────────────────────
  C: { cuerdas: 'x32010' },
  'C#': { cuerdas: 'x46664', cejilla: cinco(4) },
  D: { cuerdas: 'xx0232' },
  'D#': { cuerdas: 'xx1343' },
  E: { cuerdas: '022100' },
  F: { cuerdas: '133211', cejilla: seis(1) },
  'F#': { cuerdas: '244322', cejilla: seis(2) },
  G: { cuerdas: '320003' },
  'G#': { cuerdas: '466544', cejilla: seis(4) },
  A: { cuerdas: 'x02220' },
  'A#': { cuerdas: 'x13331', cejilla: cinco(1) },
  B: { cuerdas: 'x24442', cejilla: cinco(2) },

  // ── Menores ────────────────────────────────────────────────────────────────
  Cm: { cuerdas: 'x35543', cejilla: cinco(3) },
  'C#m': { cuerdas: 'x46654', cejilla: cinco(4) },
  Dm: { cuerdas: 'xx0231' },
  'D#m': { cuerdas: 'xx1342' },
  Em: { cuerdas: '022000' },
  Fm: { cuerdas: '133111', cejilla: seis(1) },
  'F#m': { cuerdas: '244222', cejilla: seis(2) },
  Gm: { cuerdas: '355333', cejilla: seis(3) },
  'G#m': { cuerdas: '466444', cejilla: seis(4) },
  Am: { cuerdas: 'x02210' },
  'A#m': { cuerdas: 'x13321', cejilla: cinco(1) },
  Bm: { cuerdas: 'x24432', cejilla: cinco(2) },

  // ── Séptimas de dominante ──────────────────────────────────────────────────
  C7: { cuerdas: 'x32310' },
  'C#7': { cuerdas: 'x46464', cejilla: cinco(4) },
  D7: { cuerdas: 'xx0212' },
  'D#7': { cuerdas: 'xx1323' },
  E7: { cuerdas: '020100' },
  F7: { cuerdas: '131211', cejilla: seis(1) },
  'F#7': { cuerdas: '242322', cejilla: seis(2) },
  G7: { cuerdas: '320001' },
  'G#7': { cuerdas: '464544', cejilla: seis(4) },
  A7: { cuerdas: 'x02020' },
  'A#7': { cuerdas: 'x13131', cejilla: cinco(1) },
  B7: { cuerdas: 'x21202' },

  // ── Menores con séptima ────────────────────────────────────────────────────
  Cm7: { cuerdas: 'x35343', cejilla: cinco(3) },
  'C#m7': { cuerdas: 'x46454', cejilla: cinco(4) },
  Dm7: { cuerdas: 'xx0211' },
  'D#m7': { cuerdas: 'xx1322' },
  Em7: { cuerdas: '020000' },
  Fm7: { cuerdas: '131111', cejilla: seis(1) },
  'F#m7': { cuerdas: '242222', cejilla: seis(2) },
  Gm7: { cuerdas: '353333', cejilla: seis(3) },
  'G#m7': { cuerdas: '464444', cejilla: seis(4) },
  Am7: { cuerdas: 'x02010' },
  'A#m7': { cuerdas: 'x13121', cejilla: cinco(1) },
  Bm7: { cuerdas: 'x20202' },
}

/** El catálogo que usa la app: las propias primero, después chords-db. */
export const DIGITACIONES: Catalogo = combinarCatalogos(
  DIGITACIONES_PROPIAS,
  chordsDb.acordes as Catalogo
)
