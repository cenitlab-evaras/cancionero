import { describe, expect, test } from 'vitest'
import { NIVELES, esNivelValido, nivelEfectivo } from './nivel'

describe('nivelEfectivo', () => {
  test('el admin sin coro siempre ve Alta, aunque haya elegido otra', () => {
    expect(nivelEfectivo({ rol: 'admin', rolLocal: null, guardado: 'facil' })).toBe('alta')
  })

  test('el admin que dirige usa su elección; sin elección, Alta', () => {
    expect(nivelEfectivo({ rol: 'admin', rolLocal: 'director', guardado: 'media' })).toBe('media')
    expect(nivelEfectivo({ rol: 'admin', rolLocal: 'director', guardado: null })).toBe('alta')
  })

  test('el director sin elección ve Alta; con elección, la suya', () => {
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: 'director', guardado: null })).toBe('alta')
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: 'director', guardado: 'facil' })).toBe('facil')
  })

  test('el miembro sin elección ve Fácil; con elección, la suya', () => {
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: 'miembro', guardado: null })).toBe('facil')
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: 'miembro', guardado: 'alta' })).toBe('alta')
  })

  test('un usuario sin coro sin elección ve Media', () => {
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: null, guardado: null })).toBe('media')
  })

  test('solo los tres valores nuevos son niveles', () => {
    expect(NIVELES).toEqual(['facil', 'media', 'alta'])
    expect(esNivelValido('facil')).toBe(true)
    expect(esNivelValido('simple')).toBe(false)
    expect(esNivelValido(null)).toBe(false)
  })
})
