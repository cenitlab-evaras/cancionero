import type { Catalogo, Digitacion } from './digitaciones'
import { leerCuerdas, ubicarEnChordsDb } from './chords-db'

/**
 * Encuentra cómo se toca un acorde (H5 · docs/PRD.md §9).
 *
 * El catálogo entra por parámetro, no importado adentro: así el motor es puro
 * de verdad y el test puede pasarle uno falso.
 *
 * Un acorde puede tener varias posiciones (chords-db, 2026-12-25):
 * `buscarDigitaciones` las da todas, en orden; `buscarDigitacion`, la primera.
 *
 * Devuelve `null` —nunca lanza— cuando no conoce el acorde. Ese `null` no es un
 * fallo: es el estado que §14 diseñó, y la barra lo pinta como
 * "sin digitación para «X»" sin romperse.
 */

export type DigitacionResuelta = {
  /** Lo que el catálogo declara, tal cual: `x32010` (o `8-10-10-9-8-8`). Se muestra bajo el diagrama. */
  cuerdas: string
  /** Seis posiciones, de la 6ª cuerda a la 1ª. `null` muda · `0` al aire · `n` traste. */
  trastes: (number | null)[]
  cejilla: { traste: number; desde: number; hasta: number } | null
  /** Primer traste de la ventana de cinco que dibuja el diagrama. */
  trasteInicial: number
}

/** Cuántos trastes muestra el diagrama. */
const VENTANA = 5

/**
 * Dónde empieza la ventana del diagrama.
 *
 * Se DERIVA de los trastes, no se declara en el dato: declararla a mano sería
 * un derivado guardado, que es un derivado que algún día miente.
 *
 * Con una cuerda al aire hay que ver la cejuela si se puede, porque el
 * círculo se dibuja encima de ella. Y si todo cabe en los primeros cinco
 * trastes, la cejuela sigue siendo la referencia que un guitarrista espera.
 * Pero si lo pisado no cabe desde la cejuela (chords-db trae posiciones como
 * `x-0-7-7-10-9`), la ventana se va arriba igual: un punto fuera del dibujo
 * sería un diagrama que miente. Las cuerdas al aire siguen marcadas arriba.
 */
function calcularTrasteInicial(trastes: (number | null)[]): number {
  const pisados = trastes.filter((t): t is number => t !== null && t > 0)
  if (pisados.length === 0) return 1
  if (Math.max(...pisados) <= VENTANA) return 1
  return Math.min(...pisados)
}

function resolver(entrada: Digitacion): DigitacionResuelta {
  const trastes = leerCuerdas(entrada.cuerdas)
  return {
    cuerdas: entrada.cuerdas,
    trastes,
    cejilla: entrada.cejilla ?? null,
    trasteInicial: calcularTrasteInicial(trastes),
  }
}

/**
 * Todas las posiciones de un acorde, la recomendada primero. Lista vacía si no
 * se conoce.
 *
 * **Acordes con bajo (decisión del 2026-12-25, reemplaza a la de H5).** `D/F#`
 * se busca en chords-db como `D` con sufijo `/F#`, y `Am/G` como `m/G`. Si
 * chords-db no trae la combinación (`A9/C#`), no cae al acorde base: `G/B`
 * dibujado como `G` no dice dónde va el bajo, que es justo lo que el cifrado
 * pide. Sigue siendo estable al transponer porque chords-db trae cada familia
 * con bajo (mayor/bajo, menor/bajo, m9/bajo) en las doce claves, y el
 * generador descarta las que no (`7/G`): o la familia está en todos los tonos,
 * o en ninguno.
 *
 * Los bemoles (`Bb`, `Eb`) llegan de cifrados sin transponer; el traductor los
 * lleva a la clave que use chords-db, igual que los sostenidos que emite
 * `transponer`.
 */
export function buscarDigitaciones(acorde: string, catalogo: Catalogo): DigitacionResuelta[] {
  const nombre = acorde.trim()
  if (nombre === '') return []
  const donde = ubicarEnChordsDb(nombre, (clave, sufijo) => (catalogo[clave]?.[sufijo]?.length ?? 0) > 0)
  if (!donde) return []
  return catalogo[donde.clave][donde.sufijo].map(resolver)
}

/**
 * Junta las digitaciones escritas a mano con las de chords-db: las propias van
 * primero en su acorde y las repetidas no se duplican. `propias` va por nombre
 * del coro (`C#m`); se ubica con el mismo traductor que usa la búsqueda.
 */
export function combinarCatalogos(propias: Record<string, Digitacion>, chordsDb: Catalogo): Catalogo {
  const resultado: Catalogo = {}
  for (const [clave, sufijos] of Object.entries(chordsDb)) {
    resultado[clave] = {}
    for (const [sufijo, lista] of Object.entries(sufijos)) resultado[clave][sufijo] = [...lista]
  }
  for (const [nombre, d] of Object.entries(propias)) {
    const donde = ubicarEnChordsDb(nombre, () => true)
    if (!donde) throw new Error(`Digitación propia con nombre ilegible: ${nombre}`)
    const lista = ((resultado[donde.clave] ??= {})[donde.sufijo] ??= [])
    resultado[donde.clave][donde.sufijo] = [d, ...lista.filter((x) => x.cuerdas !== d.cuerdas)]
  }
  return resultado
}

export function buscarDigitacion(acorde: string, catalogo: Catalogo): DigitacionResuelta | null {
  return buscarDigitaciones(acorde, catalogo)[0] ?? null
}
