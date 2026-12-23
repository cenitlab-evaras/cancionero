import { describe, expect, test } from 'vitest'
import { codigoValido, enlaceWhatsApp, extraerOrigen } from './bot-enlace'

describe('codigoValido', () => {
  test('acepta códigos de 2 a 30 caracteres en mayúsculas, dígitos y guion', () => {
    expect(codigoValido('JORNADA-ENE')).toBe(true)
    expect(codigoValido('AB')).toBe(true)
    expect(codigoValido('SANJOSE2026')).toBe(true)
  })

  test('rechaza códigos de un carácter, minúsculas o caracteres fuera de la regla', () => {
    expect(codigoValido('A')).toBe(false)
    expect(codigoValido('sanjose')).toBe(false)
    expect(codigoValido('SAN JOSE')).toBe(false)
    expect(codigoValido('SAN_JOSE')).toBe(false)
    expect(codigoValido('A'.repeat(31))).toBe(false)
    expect(codigoValido('')).toBe(false)
  })
})

describe('extraerOrigen', () => {
  test('encuentra CANCIONERO-<código> sin distinguir mayúsculas y lo devuelve en mayúsculas', () => {
    expect(extraerOrigen('hola (código cancionero-sanjose)')).toBe('SANJOSE')
  })

  test('devuelve null si el texto no trae el código', () => {
    expect(extraerOrigen('hola')).toBeNull()
  })

  test('devuelve el primer código cuando hay más de uno', () => {
    expect(extraerOrigen('CANCIONERO-UNO y luego CANCIONERO-DOS')).toBe('UNO')
  })

  test('devuelve null si el código extraído no pasa codigoValido', () => {
    expect(extraerOrigen('CANCIONERO-A')).toBeNull()
  })
})

describe('enlaceWhatsApp', () => {
  test('deja solo dígitos del número y codifica el mensaje con el código', () => {
    const enlace = enlaceWhatsApp('+56 9 1234 5678', 'SANJOSE')
    expect(enlace.startsWith('https://wa.me/56912345678?text=')).toBe(true)
    const texto = decodeURIComponent(enlace.split('?text=')[1])
    expect(texto).toContain('CANCIONERO-SANJOSE')
    expect(texto).toBe('Hola, quiero conocer CantaCenit 🎶 (código CANCIONERO-SANJOSE)')
    // crm-mj desvía la conversación al bot por este código, no por la frase:
    // cambia el nombre de la app, el código se queda (y los QR impresos siguen sirviendo).
    expect(texto).toContain('(código CANCIONERO-SANJOSE)')
  })
})
