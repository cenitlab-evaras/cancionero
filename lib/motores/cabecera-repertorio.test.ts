import { describe, expect, it } from 'vitest'
import { hrefDeVista, momentoActivo } from './cabecera-repertorio'

describe('hrefDeVista', () => {
  it('«Por momento» es la URL limpia', () => {
    expect(hrefDeVista('momentos', '')).toBe('/repertorio')
  })
  it('«Todas» lleva vista=todas', () => {
    expect(hrefDeVista('todas', '')).toBe('/repertorio?vista=todas')
  })
  it('conserva la búsqueda en las dos vistas, y nada más', () => {
    expect(hrefDeVista('momentos', 'abre tu')).toBe('/repertorio?q=abre+tu')
    expect(hrefDeVista('todas', 'gloria')).toBe('/repertorio?vista=todas&q=gloria')
  })
  it('una búsqueda de puros espacios no ensucia la URL', () => {
    expect(hrefDeVista('todas', '   ')).toBe('/repertorio?vista=todas')
  })
})

describe('momentoActivo', () => {
  const secciones = [
    { codigo: 'entrada', top: -400 },
    { codigo: 'perdon', top: 120 },
    { codigo: 'gloria', top: 600 },
  ]

  it('sin secciones no hay momento activo', () => {
    expect(momentoActivo([], 170, false)).toBeNull()
  })
  it('arriba de todo, el primero aunque su título no haya llegado al borde', () => {
    expect(momentoActivo([{ codigo: 'entrada', top: 300 }, { codigo: 'perdon', top: 900 }], 170, false)).toBe('entrada')
  })
  it('es la última sección cuyo título ya pasó bajo el borde', () => {
    expect(momentoActivo(secciones, 170, false)).toBe('perdon')
  })
  it('el borde es inclusivo', () => {
    expect(momentoActivo(secciones, 120, false)).toBe('perdon')
    expect(momentoActivo(secciones, 119, false)).toBe('entrada')
  })
  it('al fondo de la página manda la última, aunque sea corta', () => {
    expect(momentoActivo(secciones, 170, true)).toBe('gloria')
  })
  it('una sección que no está en la página (top null) se salta', () => {
    expect(
      momentoActivo([{ codigo: 'entrada', top: -10 }, { codigo: 'perdon', top: null }], 170, false)
    ).toBe('entrada')
  })
})
