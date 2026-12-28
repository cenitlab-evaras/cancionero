import { describe, expect, it } from 'vitest'
import { renderizarCifrado } from './renderizar-cifrado'
import { versoEnPalabras, type Palabra } from './verso-en-palabras'

/** La primera línea del cifrado, sin partir. */
function linea(chordpro: string) {
  return renderizarCifrado(chordpro).lineas[0]
}

/** Las palabras en forma legible: `[A]qui` = acorde sobre «qui». */
function leer(palabras: Palabra[]): string[] {
  return palabras.map((p) => p.piezas.map((x) => (x.acorde ? `[${x.acorde.acorde}]` : '') + x.texto).join(''))
}

describe('versoEnPalabras', () => {
  it('pega cada acorde a la sílaba de su columna', () => {
    expect(leer(versoEnPalabras(linea('[E]Desde niño te qui[A]ero')))).toEqual([
      '[E]Desde',
      'niño',
      'te',
      'qui[A]ero',
    ])
  })

  it('una palabra partida por un acorde sigue siendo una sola palabra', () => {
    const palabras = versoEnPalabras(linea('Je[D]sús'))
    expect(palabras).toHaveLength(1)
    expect(palabras[0].piezas.map((p) => p.texto)).toEqual(['Je', 'sús'])
  })

  it('el acorde sobre un espacio salta al comienzo de la palabra siguiente', () => {
    expect(leer(versoEnPalabras(linea('te[A] quiero')))).toEqual(['te', '[A]quiero'])
  })

  it('una línea solo de acordes da una palabra por acorde', () => {
    expect(leer(versoEnPalabras(linea('[E9] [A] [E9] [A]')))).toEqual(['[E9]', '[A]', '[E9]', '[A]'])
    expect(leer(versoEnPalabras(linea('[E9][A]')))).toEqual(['[E9]', '[A]'])
  })

  it('el acorde al final del verso queda pegado a la última palabra', () => {
    expect(leer(versoEnPalabras(linea('amén[G]')))).toEqual(['amén[G]'])
  })

  it('juntar las piezas devuelve la letra sin espacios repetidos', () => {
    const l = linea('[C]Mi   a[G]migo [Am]Jesús, [F]  me has [G]amado')
    const texto = versoEnPalabras(l)
      .map((p) => p.piezas.map((x) => x.texto).join(''))
      .join(' ')
    expect(texto).toBe(l.texto.trim().replace(/ +/g, ' '))
  })

  it('no pierde ni repite acordes, y los deja en orden', () => {
    const l = linea('[C]Mi   a[G]migo [Am]Jesús, [F]  me has [G]amado [D]')
    const indices = versoEnPalabras(l).flatMap((p) => p.piezas.flatMap((x) => (x.acorde ? [x.acorde.indice] : [])))
    expect(indices).toEqual(l.acordes.map((a) => a.indice))
  })

  it('una línea sin acordes es solo palabras', () => {
    expect(leer(versoEnPalabras(linea('Ven y verás')))).toEqual(['Ven', 'y', 'verás'])
  })
})

describe('versoEnPalabras · columna de cada pieza (para mover el acorde)', () => {
  // El arrastre del director, en letra proporcional, sabe sobre qué letra
  // cayó el dedo, no la columna. `desde` traduce: columna = desde + posición
  // dentro del trozo. Sin esto el acorde se movía a otra sílaba de la que se
  // soltó (o no se movía: 2026-12-27, «yo debería poder mover la nota»).
  function columnas(chordpro: string) {
    const l = linea(chordpro)
    return versoEnPalabras(l).flatMap((p) => p.piezas.map((x) => [x.texto, x.desde]))
  }

  it('cada pieza dice en qué columna del verso empieza', () => {
    expect(columnas('[E]Desde niño te qui[A]ero')).toEqual([
      ['Desde', 0],
      ['niño', 6],
      ['te', 11],
      ['qui', 14],
      ['ero', 17],
    ])
  })

  it('cuenta los espacios repetidos aunque no se pinten', () => {
    // «Mira   como»: tres espacios en el original, uno en pantalla.
    expect(columnas('Mira   [F]como')).toEqual([
      ['Mira', 0],
      ['como', 7],
    ])
  })

  it('el texto de la pieza es el del verso desde esa columna', () => {
    const l = linea('[C]Mira como a[F]clara en la cordi[G]llera')
    for (const pieza of versoEnPalabras(l).flatMap((p) => p.piezas)) {
      expect(l.texto.slice(pieza.desde, pieza.desde + pieza.texto.length)).toBe(pieza.texto)
    }
  })

  it('un acorde sin letra queda en la columna del final', () => {
    expect(columnas('amor[G]')).toEqual([
      ['amor', 0],
      ['', 4],
    ])
  })
})
