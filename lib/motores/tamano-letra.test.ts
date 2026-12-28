import { describe, expect, test } from 'vitest'
import {
  NOMBRES_TAMANO,
  PIXELES,
  PISO_AJUSTE,
  TAMANOS,
  TAMANO_POR_DEFECTO,
  cambiarTamano,
  esTamanoValido,
  presetDePixeles,
  siguienteTamano,
  tamanoAlAncho,
  tamanoDeLectura,
} from './tamano-letra'

/**
 * El tamaño de letra del cifrado (RN-14, revisada el 2026-11-23).
 *
 * Tres presets reales —Pequeño 18 px, Regular 22 px, Grande 28 px— en vez de
 * una grilla de 14 a 32 de a 2. Es de la PERSONA, no del canto: quien ve poco
 * lo elige una vez y vale en todo el repertorio y en toda la misa.
 */
describe('tamaño de letra', () => {
  test('los presets son Pequeño 18, Regular 22 y Grande 28', () => {
    expect([PIXELES.pequeno, PIXELES.regular, PIXELES.grande]).toEqual([18, 22, 28])
    expect(TAMANOS).toEqual(['pequeno', 'regular', 'grande'])
    expect(TAMANO_POR_DEFECTO).toBe('regular')
  })

  test('valida lo que llega de afuera: solo los tres píxeles de los presets', () => {
    expect(esTamanoValido(18)).toBe(true)
    expect(esTamanoValido(22)).toBe(true)
    expect(esTamanoValido(28)).toBe(true)
    expect(esTamanoValido(20)).toBe(false)
    // Lo que llega de la base o de un formulario puede ser texto.
    expect(esTamanoValido('18')).toBe(false)
  })

  test('normaliza un píxel viejo al preset más cercano', () => {
    expect(presetDePixeles(14)).toBe('pequeno')
    expect(presetDePixeles(24)).toBe('regular')
    expect(presetDePixeles(32)).toBe('grande')
  })

  test('un paso más grande o más chico, sin salirse de la lista', () => {
    expect(siguienteTamano('regular', 1)).toBe('grande')
    expect(siguienteTamano('pequeno', -1)).toBe('pequeno')
  })

  test('cambiarTamano devuelve el píxel del preset siguiente y topa en los extremos', () => {
    expect(cambiarTamano('pequeno', 1)).toBe(22)
    // Un valor viejo (16 px) se normaliza antes de moverse.
    expect(cambiarTamano(16, 1)).toBe(22)
    expect(cambiarTamano(22, -1)).toBe(18)
    expect(cambiarTamano('grande', 1)).toBe(28)
    expect(cambiarTamano('pequeno', -1)).toBe(18)
  })

  test('Fácil sin elección usa Grande; Media y Alta respetan lo guardado', () => {
    expect(tamanoDeLectura('facil', 22, false)).toBe(28)
    expect(tamanoDeLectura('facil', 18, true)).toBe(18)
    expect(tamanoDeLectura('media', 22, false)).toBe(22)
    expect(tamanoDeLectura('alta', 18, true)).toBe(18)
  })

  test('nombres visibles de los presets', () => {
    expect(NOMBRES_TAMANO).toEqual({ pequeno: 'Pequeño', regular: 'Regular', grande: 'Grande' })
  })
})

describe('tamanoAlAncho', () => {
  test('achica lo justo para que el verso más largo quepa', () => {
    // 400 px a 28 → en 328 px cabe a 22,96 → 22.
    expect(tamanoAlAncho({ versoMasLargo: 400, anchoDisponible: 328, techo: 28 })).toBe(22)
  })
  test('no pasa del techo cuando el verso ya cabe', () => {
    expect(tamanoAlAncho({ versoMasLargo: 200, anchoDisponible: 328, techo: 28 })).toBe(28)
  })
  test('no baja del piso de 20 px aunque el verso no quepa', () => {
    expect(tamanoAlAncho({ versoMasLargo: 900, anchoDisponible: 328, techo: 28 })).toBe(PISO_AJUSTE)
  })
  test('con un techo bajo el piso, manda el techo', () => {
    expect(tamanoAlAncho({ versoMasLargo: 900, anchoDisponible: 328, techo: 18 })).toBe(18)
  })
  test('sin medida todavía, usa el techo', () => {
    expect(tamanoAlAncho({ versoMasLargo: 0, anchoDisponible: 328, techo: 22 })).toBe(22)
  })
})
