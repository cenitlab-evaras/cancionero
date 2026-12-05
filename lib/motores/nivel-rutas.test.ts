import { describe, expect, test } from 'vitest'
import { NIVELES } from './nivel'
import { nivelMinimo, nivelPermite, type Superficie } from './nivel-rutas'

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

  // Las cuatro superficies que faltaban en Task 8, más las de lectura: todas
  // las de la tabla tienen su mínimo y su portón comprobados.
  test('las superficies restantes también tienen mínimo y portón', () => {
    expect(nivelMinimo('sugerencias', 'miembro')).toBe('alta')
    expect(nivelMinimo('herramientas', 'director')).toBe('alta')
    expect(nivelMinimo('archivados', 'miembro')).toBe('alta')
    expect(nivelMinimo('miPerfil', 'director')).toBe('facil')
    expect(nivelMinimo('misasDetalle', 'miembro')).toBe('facil')
    expect(nivelMinimo('lectura', 'director')).toBe('facil')

    expect(nivelPermite('media', 'sugerencias', 'miembro')).toBe(false)
    expect(nivelPermite('alta', 'herramientas', 'miembro')).toBe(true)
    expect(nivelPermite('media', 'archivados', 'director')).toBe(false)
    expect(nivelPermite('facil', 'miPerfil', 'miembro')).toBe(true)
    expect(nivelPermite('facil', 'misasDetalle', 'director')).toBe(true)
    expect(nivelPermite('facil', 'lectura', 'miembro')).toBe(true)
  })

  test('para toda superficie, el mínimo abre y el nivel anterior no', () => {
    const superficies: Superficie[] = [
      'catalogo',
      'misasLista',
      'historial',
      'sugerencias',
      'herramientas',
      'miembros',
      'archivados',
      'favoritas',
      'miPerfil',
      'misasDetalle',
      'lectura',
    ]
    for (const superficie of superficies) {
      for (const rolLocal of ['miembro', 'director'] as const) {
        const minimo = nivelMinimo(superficie, rolLocal)
        expect(nivelPermite(minimo, superficie, rolLocal)).toBe(true)
        const anterior = NIVELES[NIVELES.indexOf(minimo) - 1]
        if (anterior) expect(nivelPermite(anterior, superficie, rolLocal)).toBe(false)
      }
    }
  })
})
