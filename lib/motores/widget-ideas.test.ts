import { describe, expect, test } from 'vitest'
import { IDEAS_WIDGET, ideasDelWidget } from './widget-ideas'

// «¿Qué quieres ver?» muestra solo 3 ideas y «Más ideas» despliega el resto
// (el dueño, 2026-12-25). Las 3 dependen de quién mira.

describe('ideasDelWidget', () => {
  test('quien arma celebraciones ve primero lo de la próxima celebración', () => {
    expect(ideasDelWidget(true).visibles).toEqual([
      'los cantos de la próxima celebración',
      'próximas celebraciones',
      'las lecturas de hoy',
    ])
  })

  test('el resto del coro ve lecturas, favoritas y los cantos de la próxima', () => {
    expect(ideasDelWidget(false).visibles).toEqual([
      'las lecturas de hoy',
      'mis favoritas',
      'los cantos de la próxima celebración',
    ])
  })

  test('siempre 3 visibles y el resto sin repetir, en el orden del catálogo', () => {
    for (const dirige of [true, false]) {
      const { visibles, resto } = ideasDelWidget(dirige)
      expect(visibles).toHaveLength(3)
      expect([...visibles, ...resto].sort()).toEqual([...IDEAS_WIDGET].sort())
      expect(resto).toEqual(IDEAS_WIDGET.filter((i) => !visibles.includes(i)))
    }
  })
})

describe('ideas · cancioneros', () => {
  test('«Más ideas» ofrece armar un cancionero', () => {
    for (const dirige of [true, false]) {
      expect(ideasDelWidget(dirige).resto.some((i) => i.startsWith('armar un cancionero'))).toBe(true)
    }
  })
})
