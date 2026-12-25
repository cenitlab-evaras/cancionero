import type { Sujeto } from '../permisos'
import type { Nivel } from './nivel'
import { PIXELES, TAMANOS, presetDePixeles } from './tamano-letra'

/**
 * Los textos y el ciclo de la lectura Escenario (Fase 2, 2026-12-16).
 *
 * Tres funciones puras que comparten las dos pantallas de lectura (el canto
 * suelto y la ejecución de la misa): el «Aa» que cicla los presets de tamaño,
 * la línea de contexto de la cabecera y la fuente del cancionero al pie.
 * Sin Supabase, sin red y sin reloj: entra un dato, sale un texto o un número.
 */

/**
 * El tamaño que sigue al tocar «Aa»: Pequeño 18 → Regular 22 → Grande 28 →
 * Pequeño 18. Lo que llega se normaliza con `presetDePixeles`, así un píxel
 * viejo de la grilla (16, 24) cae en su preset y de ahí al siguiente, no dos
 * pasos más allá. Devuelve el píxel del preset, que es lo que se guarda.
 */
export function cicloTamano(actualPx: number): number {
  const indice = TAMANOS.indexOf(presetDePixeles(actualPx))
  return PIXELES[TAMANOS[(indice + 1) % TAMANOS.length]]
}

/**
 * La línea de contexto de la lectura: «1 de 5 · Entrada · Tono E».
 *
 * Cada parte se omite si no viene: el «N de M» solo se arma con las dos mitades
 * (una posición sin total no dice nada), y el momento y el tono se agregan tal
 * como llegan, con «Tono » delante. Sin ninguna parte, devuelve `''` para que
 * la pantalla no pinte una línea vacía.
 */
export function textoContextoLectura(p: {
  posicion?: number | null
  total?: number | null
  momento?: string | null
  tono?: string | null
}): string {
  const partes: string[] = []

  if (p.posicion != null && p.total != null) {
    partes.push(`${p.posicion} de ${p.total}`)
  }
  if (p.momento) partes.push(p.momento)
  if (p.tono) partes.push(`Tono ${p.tono}`)

  return partes.join(' · ')
}

/**
 * La fuente del cancionero al pie de la lectura, con el mismo formato que ya
 * usa la ficha del canto: «{título}, canto n.º {n}, pág. {p}.» con las partes
 * que existan. Sin título no hay qué atribuir: `''`.
 */
export function textoFuenteCanto(f: {
  fuenteTitulo: string | null
  fuenteNumero: number | null
  fuentePagina: number | null
}): string {
  if (!f.fuenteTitulo) return ''

  let texto = f.fuenteTitulo
  if (f.fuenteNumero) texto += `, canto n.º ${f.fuenteNumero}`
  if (f.fuentePagina) texto += `, pág. ${f.fuentePagina}`
  return `${texto}.`
}

/**
 * El nivel con el que se leen las herramientas de la lectura (Fase 2): el
 * miembro no tiene portón Fácil en la lectura —lee con las herramientas de
 * Media (o Alta si eligió Alta)—; el director y el admin conservan su nivel.
 * Así el interruptor de notación latina, «dar el tono» y «resaltar mi cuerda»
 * no quedan prendidos sin efecto en la pantalla de quien lee.
 */
export function nivelDeLectura(sujeto: Sujeto, nivel: Nivel): Nivel {
  if (sujeto.rolLocal === 'miembro' && nivel === 'facil') return 'media'
  return nivel
}

/**
 * La línea bajo el tono en el desplegable `F# ▾` de la barra de lectura C
 * (2026-12-25): «Tono original», «+2 · original E» o, si el director fijó el
 * tono de la celebración, eso primero. `original` llega ya nombrado (americana
 * o latina); sin tonalidad declarada quedan solo los semitonos.
 */
export function resumenDelTono(p: {
  semitonos: number
  original: string | null
  fijado: boolean
}): string {
  const signo = p.semitonos > 0 ? `+${p.semitonos}` : `${p.semitonos}`
  const cambio =
    p.semitonos === 0
      ? null
      : p.original
        ? `${signo} · original ${p.original}`
        : `${signo} semitonos`
  if (p.fijado) return `Tono de la celebración · ${cambio ?? 'original'}`
  return cambio ?? 'Tono original'
}
