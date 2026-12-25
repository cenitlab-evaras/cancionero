/**
 * Resaltado de lo buscado dentro de un título (buscador de Hoy, 2026-12-25).
 *
 * Motor PURO. Usa la misma regla que `coincideBusqueda` —sin tildes, sin
 * mayúsculas, espacios colapsados, la ñ distinta de la n— pero devuelve el
 * texto ORIGINAL partido en trozos, para pintar en ámbar la parte que
 * coincide sin alterar cómo está escrito el título. Unidos, los trozos
 * reconstruyen el título intacto.
 */
import { normalizarBusqueda } from './busqueda'

export type Trozo = { texto: string; marcado: boolean }

/** Una letra con sus marcas combinantes, o marcas sueltas al comienzo. */
const GRUPO = /\P{M}\p{M}*|\p{M}+/gu

/**
 * Parte `titulo` en trozos, marcando la PRIMERA aparición de `termino`.
 * Sin término o sin coincidencia en el título (p. ej. coincidió por autor o
 * por número del cancionero), devuelve el título entero sin marcar.
 */
export function resaltarCoincidencia(titulo: string, termino: string): Trozo[] {
  const entero: Trozo[] = titulo ? [{ texto: titulo, marcado: false }] : []
  const aguja = normalizarBusqueda(termino)
  if (aguja === '') return entero

  // El título normalizado, carácter a carácter, con el tramo del original del
  // que salió cada uno.
  let normal = ''
  const origen: { desde: number; hasta: number }[] = []
  for (const m of titulo.matchAll(GRUPO)) {
    const desde = m.index
    const hasta = desde + m[0].length
    if (/^\s+$/.test(m[0])) {
      // Espacio inicial: se ignora. Repetido: su tramo se suma al anterior.
      if (normal === '') continue
      if (normal.endsWith(' ')) {
        origen[origen.length - 1].hasta = hasta
        continue
      }
      normal += ' '
      origen.push({ desde, hasta })
      continue
    }
    const letras = normalizarBusqueda(m[0])
    for (let k = 0; k < letras.length; k++) {
      normal += letras[k]
      origen.push({ desde, hasta })
    }
  }

  const i = normal.indexOf(aguja)
  if (i < 0) return entero

  const inicio = origen[i].desde
  const fin = origen[i + aguja.length - 1].hasta
  const trozos: Trozo[] = []
  if (inicio > 0) trozos.push({ texto: titulo.slice(0, inicio), marcado: false })
  trozos.push({ texto: titulo.slice(inicio, fin), marcado: true })
  if (fin < titulo.length) trozos.push({ texto: titulo.slice(fin), marcado: false })
  return trozos
}
