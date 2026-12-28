/**
 * El verso en palabras, con cada acorde pegado a su sílaba (2026-12-27).
 *
 * Plan de mejora tras el benchmark, paso 1: la lectura en pantalla pasa a letra
 * proporcional. En una proporcional la columna ya no sirve para ubicar el
 * acorde, así que el verso se corta en PIEZAS —el acorde y el trozo de letra
 * que va debajo— y las piezas se agrupan en PALABRAS. Una palabra nunca se
 * parte entre renglones; el verso sí se corta entre palabras, y el acorde viaja
 * con su sílaba.
 *
 * Motor PURO: entra una línea de `renderizarCifrado` (sin partir: ancho grande)
 * y sale la lista de palabras. La pantalla solo pinta esto.
 */

import type { AcordePosicionado, LineaCifrado } from './renderizar-cifrado'

export type Pieza = {
  /** El acorde que va sobre el comienzo de `texto`; sin acorde, no existe. */
  acorde?: AcordePosicionado
  texto: string
  /**
   * La columna del verso ORIGINAL donde empieza `texto` (los espacios repetidos
   * cuentan, aunque en pantalla se pinte uno solo). Sirve para volver de «qué
   * letra tocó el dedo» a la columna que guarda el cifrado: mover un acorde en
   * letra proporcional (2026-12-27).
   */
  desde: number
}

export type Palabra = { piezas: Pieza[] }

/**
 * Corta una línea de cifrado en palabras.
 *
 * Reglas:
 *   1. El acorde queda sobre la letra que empieza en su `columna`.
 *   2. Si cae sobre un espacio, salta al comienzo de la palabra siguiente: el
 *      acorde se toca al cantar esa palabra.
 *   3. Si no hay letra después (acorde al final, o una línea solo de acordes),
 *      queda como pieza sin letra.
 *   4. Juntar el texto de todas las piezas, con un espacio entre palabras, da
 *      la letra original sin espacios repetidos.
 */
export function versoEnPalabras(linea: Pick<LineaCifrado, 'texto' | 'acordes'>): Palabra[] {
  const texto = linea.texto
  const acordes = [...linea.acordes].sort((a, b) => a.columna - b.columna)

  // Los trozos entre acordes, cada uno con el acorde que lo abre.
  const trozos: Pieza[] = []
  const primera = acordes[0]?.columna ?? texto.length
  if (primera > 0) trozos.push({ texto: texto.slice(0, primera), desde: 0 })
  acordes.forEach((acorde, i) => {
    const desde = Math.min(acorde.columna, texto.length)
    const hasta = i + 1 < acordes.length ? Math.min(acordes[i + 1].columna, texto.length) : texto.length
    trozos.push({ acorde, texto: texto.slice(desde, Math.max(desde, hasta)), desde })
  })

  const palabras: Palabra[] = []
  let actual: Pieza[] = []
  let pendiente: AcordePosicionado | undefined
  const cerrar = () => {
    if (actual.length > 0) palabras.push({ piezas: actual })
    actual = []
  }

  for (const trozo of trozos) {
    // Un acorde que esperaba palabra y llega otro: el que esperaba queda solo.
    if (trozo.acorde && pendiente) {
      cerrar()
      palabras.push({ piezas: [{ acorde: pendiente, texto: '', desde: trozo.desde }] })
      pendiente = undefined
    }
    let acorde = trozo.acorde
    const partes = trozo.texto.split(/( +)/)
    let columna = trozo.desde
    partes.forEach((parte) => {
      const desde = columna
      columna += parte.length
      if (parte === '') return
      if (/^ +$/.test(parte)) {
        // Regla 2: el acorde sobre un espacio espera a la palabra siguiente.
        // (Si ya se apoyó en letra, `acorde` quedó vacío.)
        if (acorde) {
          pendiente = acorde
          acorde = undefined
        }
        cerrar()
        return
      }
      const delante = acorde ?? pendiente
      actual.push(delante ? { acorde: delante, texto: parte, desde } : { texto: parte, desde })
      acorde = undefined
      pendiente = undefined
    })
    // Trozo sin letra (regla 3): el acorde no tiene dónde apoyarse todavía.
    if (acorde) pendiente = acorde
  }
  if (pendiente) {
    // Regla 3: va pegado a la palabra si el verso termina justo ahí, o solo.
    actual.push({ acorde: pendiente, texto: '', desde: texto.length })
  }
  cerrar()
  return palabras
}
