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
