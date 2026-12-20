import { describe, expect, test } from 'vitest'
import { firmar, firmaValida } from './firma'

const CUERPO = '{"de":"+56912345678","texto":"hola CANCIONERO-SANJOSE"}'

describe('firmar', () => {
  test('devuelve un HMAC-SHA256 en hexadecimal de 64 caracteres', () => {
    expect(firmar(CUERPO, 's')).toMatch(/^[0-9a-f]{64}$/)
  })

  test('es determinista para el mismo cuerpo y secreto', () => {
    expect(firmar(CUERPO, 's')).toBe(firmar(CUERPO, 's'))
  })
})

describe('firmaValida', () => {
  test('acepta la firma generada con el mismo secreto', () => {
    expect(firmaValida(CUERPO, firmar(CUERPO, 's'), 's')).toBe(true)
  })

  test('rechaza una firma hecha con otro secreto', () => {
    expect(firmaValida(CUERPO, firmar(CUERPO, 'otro'), 's')).toBe(false)
  })

  test('rechaza un cuerpo alterado', () => {
    expect(firmaValida(CUERPO + ' ', firmar(CUERPO, 's'), 's')).toBe(false)
  })

  test('rechaza firma nula o vacía', () => {
    expect(firmaValida(CUERPO, null, 's')).toBe(false)
    expect(firmaValida(CUERPO, '', 's')).toBe(false)
  })

  test('rechaza firma de largo distinto sin lanzar', () => {
    expect(firmaValida(CUERPO, 'abcd', 's')).toBe(false)
  })

  test('rechaza cuando falta el secreto', () => {
    expect(firmaValida(CUERPO, firmar(CUERPO, 's'), undefined)).toBe(false)
    expect(firmaValida(CUERPO, firmar(CUERPO, ''), '')).toBe(false)
  })
})
