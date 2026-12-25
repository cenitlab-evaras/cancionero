import { describe, expect, it } from 'vitest'
import { PASO_LISTA, TOPE_INICIAL_LISTA, siguienteTope, topeRecordado } from './lista-progresiva'

describe('lista progresiva', () => {
  it('suma un paso sin pasarse del total', () => {
    expect(siguienteTope(TOPE_INICIAL_LISTA, 1000)).toBe(TOPE_INICIAL_LISTA + PASO_LISTA)
    expect(siguienteTope(500, 520)).toBe(520)
    expect(siguienteTope(520, 520)).toBe(520)
  })

  it('un tope recordado válido se respeta, acotado al total', () => {
    expect(topeRecordado('300', 520)).toBe(300)
    expect(topeRecordado('9999', 520)).toBe(520)
  })

  it('basura, vacío o menos que el inicial vuelve al inicial', () => {
    expect(topeRecordado(null, 520)).toBe(TOPE_INICIAL_LISTA)
    expect(topeRecordado('abc', 520)).toBe(TOPE_INICIAL_LISTA)
    expect(topeRecordado('-5', 520)).toBe(TOPE_INICIAL_LISTA)
    expect(topeRecordado('10', 520)).toBe(TOPE_INICIAL_LISTA)
  })

  it('con menos filas que el inicial, el tope es el total', () => {
    expect(topeRecordado(null, 12)).toBe(12)
  })
})
