import { describe, expect, test } from 'vitest'
import { LARGO_PARAMETRO, parametroPlantilla } from './parametro-plantilla'

describe('parametroPlantilla', () => {
  test('colapsa saltos de línea, tabs y espacios repetidos, y recorta los bordes', () => {
    expect(parametroPlantilla('  Coro\n\nSan José\t\tde     Talca  ')).toBe('Coro San José de Talca')
  })

  test('deja intacto un texto corto y limpio', () => {
    expect(parametroPlantilla('Ana')).toBe('Ana')
  })

  test('acota a 60 caracteres con «…» al final', () => {
    const largo = 'a'.repeat(100)
    const r = parametroPlantilla(largo)
    expect(Array.from(r)).toHaveLength(LARGO_PARAMETRO)
    expect(r.endsWith('…')).toBe(true)
    expect(parametroPlantilla('a'.repeat(60))).toBe('a'.repeat(60))
  })

  test('no parte un emoji al cortar', () => {
    const r = parametroPlantilla('🎶'.repeat(80))
    expect(Array.from(r)).toEqual([...Array(59).fill('🎶'), '…'])
  })

  test('el resultado nunca trae blancos que Meta rechace', () => {
    expect(parametroPlantilla(`x${' '.repeat(10)}y\n`.repeat(20))).not.toMatch(/[\n\t]| {5,}/)
  })
})
