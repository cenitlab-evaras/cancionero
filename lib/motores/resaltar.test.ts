import { describe, expect, test } from 'vitest'
import { resaltarCoincidencia } from './resaltar'

// El buscador de Hoy pinta en ámbar lo buscado dentro del título, con la misma
// regla que `coincideBusqueda`: sin tildes ni mayúsculas. Lo que se devuelve es
// el texto ORIGINAL partido en trozos: unidos, reconstruyen el título intacto.

const unir = (t: { texto: string }[]) => t.map((x) => x.texto).join('')

describe('resaltarCoincidencia', () => {
  test('marca el comienzo del título', () => {
    expect(resaltarCoincidencia('Ven y verás', 'ven y')).toEqual([
      { texto: 'Ven y', marcado: true },
      { texto: ' verás', marcado: false },
    ])
  })

  test('marca en medio del título, conservando las mayúsculas del original', () => {
    expect(resaltarCoincidencia('Espíritu Santo, ven', 'SANTO')).toEqual([
      { texto: 'Espíritu ', marcado: false },
      { texto: 'Santo', marcado: true },
      { texto: ', ven', marcado: false },
    ])
  })

  test('ignora tildes en ambos lados y devuelve las letras con tilde del título', () => {
    expect(resaltarCoincidencia('Abre tu jardín', 'jardin')).toEqual([
      { texto: 'Abre tu ', marcado: false },
      { texto: 'jardín', marcado: true },
    ])
    expect(resaltarCoincidencia('Abre tu jardin', 'jardín')).toEqual([
      { texto: 'Abre tu ', marcado: false },
      { texto: 'jardin', marcado: true },
    ])
  })

  test('la tilde escrita en forma descompuesta también cuenta como una letra', () => {
    const descompuesto = 'Mari\u0301a'
    const trozos = resaltarCoincidencia(`Ave ${descompuesto}`, 'maria')
    expect(trozos).toEqual([
      { texto: 'Ave ', marcado: false },
      { texto: descompuesto, marcado: true },
    ])
  })

  test('la ñ no es una n: «nino» no marca «Niño»', () => {
    expect(resaltarCoincidencia('Niño Dios', 'nino')).toEqual([{ texto: 'Niño Dios', marcado: false }])
    expect(resaltarCoincidencia('Niño Dios', 'niño')).toEqual([
      { texto: 'Niño', marcado: true },
      { texto: ' Dios', marcado: false },
    ])
  })

  test('espacios de sobra en el título o en lo escrito no impiden marcar', () => {
    const trozos = resaltarCoincidencia('Ven  y verás', '  ven y ')
    expect(trozos).toEqual([
      { texto: 'Ven  y', marcado: true },
      { texto: ' verás', marcado: false },
    ])
  })

  test('marca solo la primera aparición', () => {
    expect(resaltarCoincidencia('Santo, santo, santo', 'santo')).toEqual([
      { texto: 'Santo', marcado: true },
      { texto: ', santo, santo', marcado: false },
    ])
  })

  test('sin coincidencia en el título (p. ej. coincidió por autor o número), nada marcado', () => {
    expect(resaltarCoincidencia('Pescador de hombres', 'gabarain')).toEqual([
      { texto: 'Pescador de hombres', marcado: false },
    ])
  })

  test('término vacío: el título entero sin marcar', () => {
    expect(resaltarCoincidencia('Pescador de hombres', '   ')).toEqual([
      { texto: 'Pescador de hombres', marcado: false },
    ])
  })

  test('unidos, los trozos siempre reconstruyen el título original', () => {
    for (const [titulo, q] of [
      ['Señor, ten piedad', 'ten'],
      ['  Aleluya  ', 'aleluya'],
      ['ÁNGELES', 'angeles'],
      ['Mari\u0301a, madre', 'a, m'],
    ]) {
      expect(unir(resaltarCoincidencia(titulo, q))).toBe(titulo)
    }
  })
})
