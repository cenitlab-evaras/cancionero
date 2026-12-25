import { lineaPintaAcordes } from './renderizar-cifrado.ts'
import { iniciosDeSilaba } from './silabas.ts'

/**
 * Editar acordes sobre la letra — docs/superpowers/specs/2026-12-25-editar-acordes-design.md.
 *
 * Motor PURO del modo «Editar acordes»: el director corre acordes (uno o la
 * línea entera) sobre el cifrado original y guarda TODO de una vez, en una sola
 * versión del historial. Acá vive el modelo editable, cada movimiento y la
 * comprobación que hace el servidor antes de escribir.
 *
 * Decisiones que conviene leer antes de tocarlo:
 *
 *   1. **La unidad es el verso del cifrado** (la línea cruda), no el renglón
 *      que se ve a 360 px. La vista se recalcula con `renderizarCifrado` en
 *      cada movimiento; el tope de un acorde es el largo de la letra del verso.
 *   2. **El acorde se identifica por su ORDINAL** (`id`), el mismo `indice`
 *      que pinta la lectura: no cambia al moverlo aunque cruce a otro.
 *   3. **Se trabaja con la columna REAL** del cifrado. La separada
 *      (`columnaPintada`) es solo de la vista: dos acordes amontonados en la
 *      misma columna real se mueven juntos y «◀ línea ▶» no los separa.
 *   4. **El modelo es inmutable**: cada movimiento devuelve uno nuevo (o el
 *      mismo, si no hubo cambio), y así la pila de deshacer es una lista.
 */

export type AcordeEditable = {
  /** Ordinal en el canto entero, como `AcordePosicionado.indice`. */
  id: number
  acorde: string
  /** Columna real en la letra del verso, sin corchetes. */
  columna: number
}

export type VersoEditable = {
  /** Línea del cifrado crudo (0 = la primera). */
  linea: number
  /** La letra sin corchetes (sin el `\r` final, si lo había). */
  texto: string
  /** Ordenados por columna; los de la misma columna, en el orden del cifrado. */
  acordes: AcordeEditable[]
  /** Intro, puente: una línea sin letra. Se mueve de a un espacio, sin sílabas. */
  soloAcordes: boolean
  /** El largo de la letra al abrir: el tope de una línea solo de acordes. */
  largo: number
  /** `'\r'` si la línea venía de Windows; se repone al armar. */
  fin: string
}

export type ModeloEdicion = {
  /** El cifrado crudo partido en líneas: lo que no es verso se devuelve tal cual. */
  lineas: string[]
  versos: VersoEditable[]
}

/** Un acorde entre corchetes, el mismo patrón que `renderizarCifrado`. */
const ACORDE = /\[([^\]\n]+)\]/g

/** Cuánto puede crecer una línea solo de acordes hacia la derecha. */
const HOLGURA_SOLO_ACORDES = 8

function partir(cruda: string): { texto: string; acordes: { acorde: string; columna: number }[] } {
  const acordes: { acorde: string; columna: number }[] = []
  let texto = ''
  let corte = 0
  for (const m of cruda.matchAll(ACORDE)) {
    texto += cruda.slice(corte, m.index)
    acordes.push({ acorde: m[1], columna: texto.length })
    corte = m.index + m[0].length
  }
  return { texto: texto + cruda.slice(corte), acordes }
}

export function modeloDeCifrado(cifrado: string): ModeloEdicion {
  const lineas = cifrado.split('\n')
  const versos: VersoEditable[] = []
  let siguiente = 0
  lineas.forEach((cruda, linea) => {
    if (!lineaPintaAcordes(cruda)) return
    const fin = cruda.endsWith('\r') ? '\r' : ''
    const { texto, acordes } = partir(fin ? cruda.slice(0, -1) : cruda)
    if (acordes.length === 0) return
    versos.push({
      linea,
      texto,
      acordes: acordes.map((a) => ({ id: siguiente++, ...a })),
      soloAcordes: texto.trim() === '',
      largo: texto.length,
      fin,
    })
  })
  return { lineas, versos }
}

/** Hasta qué columna puede ir un acorde de este verso. */
export function topeDe(verso: VersoEditable): number {
  return verso.soloAcordes ? verso.largo + HOLGURA_SOLO_ACORDES : verso.texto.length
}

/** El verso y el acorde con ese id, o `null`. */
export function buscarAcorde(
  modelo: ModeloEdicion,
  id: number
): { verso: VersoEditable; acorde: AcordeEditable } | null {
  for (const verso of modelo.versos) {
    const acorde = verso.acordes.find((a) => a.id === id)
    if (acorde) return { verso, acorde }
  }
  return null
}

/** Ordena por columna; en la misma columna conserva el orden que traían. */
function ordenar(acordes: AcordeEditable[]): AcordeEditable[] {
  return acordes
    .map((a, i) => ({ a, i }))
    .sort((x, y) => x.a.columna - y.a.columna || x.i - y.i)
    .map(({ a }) => a)
}

function conVerso(modelo: ModeloEdicion, verso: VersoEditable): ModeloEdicion {
  return { ...modelo, versos: modelo.versos.map((v) => (v.linea === verso.linea ? verso : v)) }
}

/**
 * Lleva el acorde a una columna exacta del verso (limitada a `[0, tope]`). Puede
 * pasar sobre otros: la línea se reordena. Si llega a la columna de otro, queda
 * en el orden que tenían: el de la izquierda sigue adelante.
 */
export function moverAcorde(modelo: ModeloEdicion, id: number, columna: number): ModeloEdicion {
  const hallado = buscarAcorde(modelo, id)
  if (!hallado) return modelo
  const { verso, acorde } = hallado
  const destino = Math.max(0, Math.min(Math.round(columna), topeDe(verso)))
  if (destino === acorde.columna) return modelo
  const acordes = ordenar(verso.acordes.map((a) => (a.id === id ? { ...a, columna: destino } : a)))
  return conVerso(modelo, { ...verso, acordes })
}

/**
 * Corre todos los acordes de un verso `delta` columnas, conservando sus
 * distancias. Si alguno se saldría de la letra, no se mueve ninguno.
 */
export function moverLinea(modelo: ModeloEdicion, linea: number, delta: number): ModeloEdicion {
  const verso = modelo.versos.find((v) => v.linea === linea)
  if (!verso || delta === 0) return modelo
  const columnas = verso.acordes.map((a) => a.columna + delta)
  if (Math.min(...columnas) < 0 || Math.max(...columnas) > topeDe(verso)) return modelo
  return conVerso(modelo, {
    ...verso,
    acordes: verso.acordes.map((a) => ({ ...a, columna: a.columna + delta })),
  })
}

/**
 * Las paradas del ajuste: el inicio de cada sílaba y el final de la letra —el
 * acorde que cierra la frase cae ahí, no dentro de la última palabra—. La
 * misma regla que «Corregir este acorde».
 */
function paradas(texto: string): number[] {
  const inicios = iniciosDeSilaba(texto)
  if (inicios.length === 0) return []
  const fin = texto.trimEnd().length
  return fin > inicios[inicios.length - 1] ? [...inicios, fin] : inicios
}

/**
 * La parada más cercana a `columna` (a igual distancia, la de la izquierda).
 * Sin letra no hay sílabas: la columna queda como está.
 */
export function ajustarASilaba(texto: string, columna: number): number {
  const ps = paradas(texto)
  if (ps.length === 0) return columna
  let mejor = ps[0]
  for (const p of ps) {
    if (Math.abs(p - columna) < Math.abs(mejor - columna)) mejor = p
  }
  return mejor
}

function armar(verso: VersoEditable): string {
  const ultima = verso.acordes.reduce((n, a) => Math.max(n, a.columna), 0)
  const texto = verso.texto.padEnd(ultima, ' ')
  let salida = ''
  let cursor = 0
  for (const a of verso.acordes) {
    salida += texto.slice(cursor, a.columna) + `[${a.acorde}]`
    cursor = a.columna
  }
  return salida + texto.slice(cursor) + verso.fin
}

/**
 * El modelo en ChordPro. Un verso sin cambios devuelve su línea cruda tal cual,
 * así que sin cambios el cifrado vuelve idéntico byte a byte.
 */
export function aChordPro(modelo: ModeloEdicion): string {
  const lineas = [...modelo.lineas]
  for (const verso of modelo.versos) {
    const cruda = modelo.lineas[verso.linea]
    const antes = partir(verso.fin ? cruda.slice(0, -1) : cruda).acordes
    const igual =
      antes.length === verso.acordes.length &&
      antes.every((a, i) => a.acorde === verso.acordes[i].acorde && a.columna === verso.acordes[i].columna)
    if (!igual) lineas[verso.linea] = armar(verso)
  }
  return lineas.join('\n')
}

/** Los ids de los acordes que quedaron en otra columna que la original. */
export function tocadosDe(original: ModeloEdicion, modelo: ModeloEdicion): number[] {
  const antes = new Map(original.versos.flatMap((v) => v.acordes.map((a) => [a.id, a.columna])))
  return modelo.versos
    .flatMap((v) => v.acordes)
    .filter((a) => antes.get(a.id) !== a.columna)
    .map((a) => a.id)
    .sort((x, y) => x - y)
}

/** Cuántos acordes cambiaron de lugar: el «Guardar (n)». */
export function cambiosDe(original: ModeloEdicion, modelo: ModeloEdicion): number {
  return tocadosDe(original, modelo).length
}

function contar(claves: string[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const k of claves) m.set(k, (m.get(k) ?? 0) + 1)
  return m
}

/**
 * La comprobación del servidor antes de guardar: que entre `antes` y `despues`
 * solo cambiaron posiciones de acordes. Es decir, por cada línea:
 *
 *   · las que no pintan acordes (metaetiquetas, comentarios, quién canta),
 *     idénticas;
 *   · la misma letra (en una línea solo de acordes, el relleno de espacios
 *     puede crecer);
 *   · el mismo multiconjunto de acordes —se pueden cruzar, no cambiar, agregar,
 *     borrar ni pasar a otra línea—;
 *   · y los acordes que NO están en `tocados` (ordinales de `antes`), en su
 *     misma columna.
 */
export function soloCambianPosiciones(antes: string, despues: string, tocados: number[]): boolean {
  const la = antes.split('\n')
  const ld = despues.split('\n')
  if (la.length !== ld.length) return false
  const tocado = new Set(tocados)
  let ordinal = 0

  for (let i = 0; i < la.length; i++) {
    const pintaA = lineaPintaAcordes(la[i])
    if (pintaA !== lineaPintaAcordes(ld[i])) return false
    if (!pintaA) {
      if (la[i] !== ld[i]) return false
      continue
    }
    const a = partir(la[i])
    const d = partir(ld[i])
    const sinLetra = a.texto.trim() === ''
    if (sinLetra ? d.texto.trimEnd() !== a.texto.trimEnd() : d.texto !== a.texto) return false

    const nombresA = contar(a.acordes.map((x) => x.acorde))
    const nombresD = contar(d.acordes.map((x) => x.acorde))
    if (nombresA.size !== nombresD.size) return false
    for (const [k, n] of nombresA) if (nombresD.get(k) !== n) return false

    const fijosD = contar(d.acordes.map((x) => `${x.acorde}@${x.columna}`))
    for (const x of a.acordes) {
      const id = ordinal++
      if (tocado.has(id)) continue
      const k = `${x.acorde}@${x.columna}`
      const n = fijosD.get(k) ?? 0
      if (n === 0) return false
      fijosD.set(k, n - 1)
    }
  }
  return true
}
