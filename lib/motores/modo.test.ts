import { describe, expect, test } from 'vitest'
import { modoEfectivo } from './modo'

describe('modoEfectivo', () => {
  test('el admin y el director siempre ven normal', () => {
    expect(modoEfectivo({ rol: 'admin', rolLocal: 'miembro', guardado: 'simple' })).toBe('normal')
    expect(modoEfectivo({ rol: 'usuario', rolLocal: 'director', guardado: 'simple' })).toBe('normal')
  })

  test('un miembro sin elección entra en simple', () => {
    expect(modoEfectivo({ rol: 'usuario', rolLocal: 'miembro', guardado: null })).toBe('simple')
  })

  test('la elección explícita del miembro manda', () => {
    expect(modoEfectivo({ rol: 'usuario', rolLocal: 'miembro', guardado: 'normal' })).toBe('normal')
    expect(modoEfectivo({ rol: 'usuario', rolLocal: 'miembro', guardado: 'simple' })).toBe('simple')
  })

  test('sin coro activo, simple guardado no encierra a nadie', () => {
    expect(modoEfectivo({ rol: 'usuario', rolLocal: null, guardado: 'simple' })).toBe('normal')
  })
})
