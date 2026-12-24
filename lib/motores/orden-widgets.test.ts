import { describe, expect, it } from 'vitest'
import { aplicarOrden, mover } from './orden-widgets'

describe('aplicarOrden', () => {
  it('respeta el orden guardado', () => {
    expect(aplicarOrden(['a', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'a', 'b'])
  })
  it('un widget nuevo va al final; uno quitado se ignora', () => {
    expect(aplicarOrden(['a', 'b', 'd'], ['b', 'x', 'a'])).toEqual(['b', 'a', 'd'])
  })
  it('sin orden guardado queda el del servidor, y no duplica', () => {
    expect(aplicarOrden(['a', 'b'], [])).toEqual(['a', 'b'])
    expect(aplicarOrden(['a', 'b'], ['b', 'b'])).toEqual(['b', 'a'])
  })
})

describe('mover', () => {
  it('sube y baja una posición', () => {
    expect(mover(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b'])
    expect(mover(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c'])
  })
  it('en el borde no hace nada', () => {
    expect(mover(['a', 'b'], 'a', -1)).toEqual(['a', 'b'])
    expect(mover(['a', 'b'], 'b', 1)).toEqual(['a', 'b'])
    expect(mover(['a', 'b'], 'z', 1)).toEqual(['a', 'b'])
  })
})
