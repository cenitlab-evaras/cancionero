import { describe, expect, test } from 'vitest'
import { enlaceWhatsApp, sinConversacion, textoAvisoDescarte, ventanaWhatsApp } from './aviso-descarte'

const ahora = new Date('2026-12-22T12:00:00Z')

describe('sinConversacion (un mensaje sin conversación en curso)', () => {
  const descartada = (resueltaEn: string | null) => ({ estado: 'descartada', resueltaEn })

  test('solicitud viva: «ya tenemos»', () => {
    expect(sinConversacion({ estado: 'pendiente', resueltaEn: null }, false, ahora)).toBe('ya-tenemos')
    expect(sinConversacion({ estado: 'aprobada_miembro', resueltaEn: '2026-12-01T00:00:00Z' }, false, ahora)).toBe(
      'ya-tenemos'
    )
  })
  test('descartada hace menos de 7 días: cierre, sin repetir las preguntas', () => {
    expect(sinConversacion(descartada('2026-12-20T12:00:00Z'), false, ahora)).toBe('tras-descarte')
    expect(sinConversacion(descartada('2026-12-15T12:00:01Z'), false, ahora)).toBe('tras-descarte')
  })
  test('descartada hace 7 días o más: empieza de nuevo', () => {
    expect(sinConversacion(descartada('2026-12-15T12:00:00Z'), false, ahora)).toBe('empezar')
    expect(sinConversacion(descartada('2026-11-01T12:00:00Z'), false, ahora)).toBe('empezar')
  })
  test('descartada hace poco pero vuelve a escanear el QR: empieza de nuevo', () => {
    expect(sinConversacion(descartada('2026-12-21T12:00:00Z'), true, ahora)).toBe('empezar')
  })
  test('descartada sin fecha de resolución: empieza (no hay plazo que cuidar)', () => {
    expect(sinConversacion(descartada(null), false, ahora)).toBe('empezar')
  })
  test('sin solicitud: empieza', () => {
    expect(sinConversacion(null, false, ahora)).toBe('empezar')
  })
})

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
