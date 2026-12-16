import { describe, expect, test } from 'vitest'
import { accionPrincipal } from './portada-misa'

describe('acción principal de Mi misa', () => {
  test('con cantos: Empezar al primer canto con momento · título', () => {
    expect(
      accionPrincipal({
        id: 'm1',
        cantos: [
          { id: 'f1', titulo: 'Abre tu jardín', momentoNombre: 'Entrada' },
          { id: 'f2', titulo: 'Hoy perdóname', momentoNombre: 'Perdón' },
        ],
      })
    ).toEqual({ tipo: 'empezar', href: '/misas/m1/f1', etiqueta: 'Entrada · Abre tu jardín' })
  })

  test('sin cantos: misa vacía', () => {
    expect(accionPrincipal({ id: 'm1', cantos: [] })).toEqual({ tipo: 'vacia' })
  })
})
