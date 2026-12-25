import { describe, expect, test } from 'vitest'
import {
  CEJILLA_MAXIMA,
  OPCIONES_CEJILLA,
  esCejilla,
  semitonosQueSeTocan,
  textoCejilla,
  tonoQueSeToca,
} from './cejilla'
import { transponer, transponerAcorde } from './transponer'
import { acordesDeCanto } from './acordes-de-canto'
import { basico } from './acorde-basico'

describe('cejilla', () => {
  test('INVARIANTE · con cejilla 2 en un canto en A se tocan formas de G y suena A', () => {
    const cifrado = '[A]Santo, [D]santo, [E7]santo'
    const n = 0
    const c = 2
    const seToca = transponer(cifrado, semitonosQueSeTocan(n, c))
    expect(acordesDeCanto(seToca)).toEqual(['G', 'C', 'D7'])
    // Lo que suena: subir c semitonos lo que se toca devuelve el tono de n.
    expect(acordesDeCanto(transponer(seToca, c))).toEqual(acordesDeCanto(transponer(cifrado, n)))
    expect(textoCejilla({ cejilla: c, tocas: tonoQueSeToca('A', c), suena: 'A' })).toBe(
      'Cejilla 2 · tocas G, suena A'
    )
  })

  test('sin cejilla nada cambia', () => {
    expect(semitonosQueSeTocan(3, 0)).toBe(3)
    expect(semitonosQueSeTocan(-11, 0)).toBe(-11)
    expect(tonoQueSeToca('A', 0)).toBe('A')
    expect(textoCejilla({ cejilla: 0, tocas: 'A', suena: 'A' })).toBeNull()
  })

  test('la transposición del director (o la personal) y la cejilla se componen: n − c', () => {
    // El director fijó +2 (A → B) y el canto lleva cejilla 2: se toca A, suena B.
    expect(semitonosQueSeTocan(2, 2)).toBe(0)
    expect(transponerAcorde('A', semitonosQueSeTocan(2, 2))).toBe('A')
    expect(semitonosQueSeTocan(5, 2)).toBe(3)
  })

  test('n − c siempre queda en −11…11, lo que acepta «Corregir este acorde»', () => {
    for (let n = -11; n <= 11; n++) {
      for (let c = 0; c <= CEJILLA_MAXIMA; c++) {
        const s = semitonosQueSeTocan(n, c)
        expect(s).toBeGreaterThanOrEqual(-11)
        expect(s).toBeLessThanOrEqual(11)
        // Y es la misma tonalidad que n − c.
        expect(transponerAcorde('C', s)).toBe(transponerAcorde('C', n - c))
      }
    }
  })

  test('Básico compone después: basico(transponer(cifrado, n − c))', () => {
    const cifrado = '[A7M]Gloria [E4]a Dios'
    expect(acordesDeCanto(basico(transponer(cifrado, semitonosQueSeTocan(0, 2))))).toEqual([
      'G',
      'D',
    ])
  })

  test('sin tonalidad conocida, solo el traste', () => {
    expect(textoCejilla({ cejilla: 3, tocas: null, suena: null })).toBe('Cejilla 3')
  })

  test('Do-Re-Mi: el motor no elige notación, usa los nombres que recibe', () => {
    expect(textoCejilla({ cejilla: 2, tocas: 'Sol', suena: 'La' })).toBe(
      'Cejilla 2 · tocas Sol, suena La'
    )
  })

  test('rango 0–7', () => {
    expect([0, 1, 7].every(esCejilla)).toBe(true)
    expect([-1, 8, 2.5, '2', null].some(esCejilla)).toBe(false)
    expect(OPCIONES_CEJILLA.map((o) => o.valor)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(OPCIONES_CEJILLA[0].etiqueta).toBe('Sin cejilla')
    expect(OPCIONES_CEJILLA[2].etiqueta).toBe('Traste 2')
  })
})
