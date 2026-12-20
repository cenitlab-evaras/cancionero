import { describe, expect, test } from 'vitest'
import { mostrarSeleccionMultiple } from './repertorio-vista'

describe('mostrarSeleccionMultiple', () => {
  test('solo con permiso de editar y en la vista por momento', () => {
    expect(mostrarSeleccionMultiple(true, undefined)).toBe(true)
    expect(mostrarSeleccionMultiple(true, 'todas')).toBe(false)
    expect(mostrarSeleccionMultiple(false, undefined)).toBe(false)
    expect(mostrarSeleccionMultiple(false, 'todas')).toBe(false)
  })
})
