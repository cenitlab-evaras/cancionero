import { describe, expect, test } from 'vitest'
import { avisoDelCambio, comoDeshacer, type CambioDelArmado } from './deshacer-armado'

const agregado: CambioDelArmado = {
  tipo: 'agregado',
  cantoId: 'c1',
  titulo: 'Pescador de hombres',
  momentoNombre: 'Entrada',
}

const quitado: CambioDelArmado = {
  tipo: 'quitado',
  cantoId: 'c2',
  momentoId: 'm-comunion',
  titulo: 'Alma misionera',
  momentoNombre: 'Comunión',
  tonoDeMisa: -2,
}

describe('comoDeshacer', () => {
  test('deshacer un agregado quita la fila de ese canto', () => {
    const asignados = [
      { id: 'f9', cantoId: 'c9' },
      { id: 'f1', cantoId: 'c1' },
    ]
    expect(comoDeshacer(agregado, asignados)).toEqual({ tipo: 'quitar', filaId: 'f1' })
  })

  test('si el canto agregado ya no está en la misa, no hay nada que deshacer', () => {
    expect(comoDeshacer(agregado, [{ id: 'f9', cantoId: 'c9' }])).toBeNull()
  })

  test('deshacer un quitado lo vuelve a poner en su momento y con su tono fijado', () => {
    expect(comoDeshacer(quitado, [])).toEqual({
      tipo: 'agregar',
      cantoId: 'c2',
      momentoId: 'm-comunion',
      transposicion: -2,
    })
  })

  test('un quitado sin tono fijado vuelve sin tono fijado', () => {
    expect(comoDeshacer({ ...quitado, tonoDeMisa: null }, [])).toMatchObject({ transposicion: null })
  })

  test('si el canto quitado ya volvió a la misa, no se agrega dos veces', () => {
    expect(comoDeshacer(quitado, [{ id: 'f2', cantoId: 'c2' }])).toBeNull()
  })
})

describe('avisoDelCambio', () => {
  test('dice qué canto y en qué momento', () => {
    expect(avisoDelCambio(agregado)).toBe('Agregaste «Pescador de hombres» en Entrada')
    expect(avisoDelCambio(quitado)).toBe('Quitaste «Alma misionera» de Comunión')
  })
})
