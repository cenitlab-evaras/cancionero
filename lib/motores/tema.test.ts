import { describe, expect, test } from 'vitest'
import { COLOR_BARRA, NOMBRES_TEMA, esTema, siguienteTema } from './tema'

describe('tema', () => {
  test('la rueda es Noche → Papel → Alto → Noche', () => {
    expect(siguienteTema('oscuro')).toBe('claro')
    expect(siguienteTema('claro')).toBe('alto')
    expect(siguienteTema('alto')).toBe('oscuro')
  })

  test('esTema rechaza valores desconocidos', () => {
    expect(esTema('oscuro')).toBe(true)
    expect(esTema('gris')).toBe(false)
    expect(esTema(null)).toBe(false)
  })

  test('nombres visibles y color de barra Escenario', () => {
    expect(NOMBRES_TEMA).toEqual({
      oscuro: 'Oscuro cálido',
      claro: 'Claro papel',
      alto: 'Alto contraste',
    })
    expect(COLOR_BARRA.oscuro).toBe('#0b0a08')
  })
})
