import { describe, expect, test } from 'vitest'
import { enlaceWhatsApp, textoAvisoDescarte, ventanaWhatsApp } from './aviso-descarte'

const ahora = new Date('2026-12-22T12:00:00Z')

describe('ventanaWhatsApp', () => {
  test('abierta dentro de 24 h, con su hora de cierre', () => {
    expect(ventanaWhatsApp('2026-12-21T13:00:00Z', ahora)).toEqual({
      abierta: true,
      hasta: new Date('2026-12-22T13:00:00Z'),
    })
  })
  test('cerrada justo a las 24 h y después', () => {
    expect(ventanaWhatsApp('2026-12-21T12:00:00Z', ahora).abierta).toBe(false)
    expect(ventanaWhatsApp('2026-12-20T12:00:00Z', ahora).abierta).toBe(false)
  })
  test('sin último mensaje: cerrada', () => {
    expect(ventanaWhatsApp(null, ahora)).toEqual({ abierta: false, hasta: null })
  })
  test('fecha inválida: cerrada', () => {
    expect(ventanaWhatsApp('no-es-fecha', ahora)).toEqual({ abierta: false, hasta: null })
  })
})

describe('textoAvisoDescarte', () => {
  test('texto con nombre', () => {
    expect(textoAvisoDescarte('Ana')).toBe(
      'Hola Ana, gracias por escribirnos 🙏 Por ahora no podemos sumarte al Cancionero. Si más adelante quieres intentarlo, escanea el código QR de nuevo.'
    )
  })
  test('texto sin nombre ni espacios de más', () => {
    expect(textoAvisoDescarte(null)).toMatch(/^Hola, gracias/)
    expect(textoAvisoDescarte('  ')).toMatch(/^Hola, gracias/)
    expect(textoAvisoDescarte('  Ana  ')).toMatch(/^Hola Ana, gracias/)
  })
})

describe('enlaceWhatsApp', () => {
  test('wa.me con solo dígitos y texto codificado', () => {
    expect(enlaceWhatsApp('+56 9 1234-5678', 'Hola Ana 🙏')).toBe(
      'https://wa.me/56912345678?text=Hola%20Ana%20%F0%9F%99%8F'
    )
  })
})
