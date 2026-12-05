import { describe, expect, test } from 'vitest'
import { nivelMinimo, nivelPermite } from './nivel-rutas'

describe('nivel-rutas', () => {
  test('las superficies del director y del miembro tienen sus mínimos', () => {
    expect(nivelMinimo('historial', 'miembro')).toBe('alta')
    expect(nivelMinimo('historial', 'director')).toBe('alta')
    expect(nivelMinimo('misasLista', 'director')).toBe('facil')
    expect(nivelMinimo('misasLista', 'miembro')).toBe('media')
    expect(nivelMinimo('miembros', 'director')).toBe('media')
    expect(nivelMinimo('catalogo', 'miembro')).toBe('media')
    expect(nivelMinimo('favoritas', 'miembro')).toBe('facil')
  })

  test('un nivel menor no abre la superficie; el mínimo y los mayores sí', () => {
    expect(nivelPermite('facil', 'historial', 'miembro')).toBe(false)
    expect(nivelPermite('alta', 'historial', 'miembro')).toBe(true)
    expect(nivelPermite('facil', 'misasLista', 'director')).toBe(true)
    expect(nivelPermite('facil', 'catalogo', 'director')).toBe(false)
    expect(nivelPermite('media', 'catalogo', 'director')).toBe(true)
    expect(nivelPermite('media', 'miembros', 'director')).toBe(true)
  })
})
