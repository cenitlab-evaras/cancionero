import { describe, expect, test } from 'vitest'
import { gruposEnOrdenLiturgico } from './momentos'

describe('gruposEnOrdenLiturgico', () => {
  test('ordena por orden litúrgico y descarta grupos vacíos', () => {
    const entrada = [
      { codigo: 'comunion', orden: 6, cantos: [{ id: 'a' }] },
      { codigo: 'vacio', orden: 2, cantos: [] },
      { codigo: 'entrada', orden: 1, cantos: [{ id: 'b' }] },
      { codigo: 'santo', orden: 5, cantos: [{ id: 'c' }] },
    ]

    expect(gruposEnOrdenLiturgico(entrada).map((g) => g.codigo)).toEqual([
      'entrada',
      'santo',
      'comunion',
    ])
    expect(entrada.map((g) => g.codigo)).toEqual(['comunion', 'vacio', 'entrada', 'santo'])
  })
})
