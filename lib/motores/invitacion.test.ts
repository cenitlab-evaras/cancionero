import { describe, expect, test } from 'vitest'
import {
  DIAS_DE_VALIDEZ,
  estaVencida,
  normalizarEmail,
  resumenDeInvitaciones,
  vencidasPrimero,
  vencimientoDesde,
} from './invitacion'

describe('invitación', () => {
  test('normaliza el correo', () => {
    expect(normalizarEmail('  Juan.Perez@Coro.CL ')).toBe('juan.perez@coro.cl')
  })

  test('sabe si una invitación venció', () => {
    expect(estaVencida('2026-11-01T00:00:00Z', new Date('2026-11-02T00:00:00Z'))).toBe(true)
    expect(estaVencida('2026-11-03T00:00:00Z', new Date('2026-11-02T00:00:00Z'))).toBe(false)
  })

  test('el instante exacto del vencimiento ya cuenta como vencido', () => {
    // La RPC acepta con `expira_en > now()`: en el segundo exacto, ya no vale.
    expect(estaVencida('2026-11-02T00:00:00Z', new Date('2026-11-02T00:00:00Z'))).toBe(true)
  })

  test('una invitación nueva vence a los siete días', () => {
    const ahora = new Date('2026-11-02T00:00:00Z')
    expect(DIAS_DE_VALIDEZ).toBe(7)
    expect(vencimientoDesde(ahora)).toBe('2026-11-09T00:00:00.000Z')
  })
})

describe('vencidasPrimero', () => {
  test('sube las vencidas y respeta el orden de llegada dentro de cada grupo', () => {
    const lista = [
      { id: 'a', vencida: false },
      { id: 'b', vencida: true },
      { id: 'c', vencida: false },
      { id: 'd', vencida: true },
    ]
    expect(vencidasPrimero(lista).map((i) => i.id)).toEqual(['b', 'd', 'a', 'c'])
  })

  test('no muta la lista que recibe', () => {
    const lista = [
      { id: 'a', vencida: false },
      { id: 'b', vencida: true },
    ]
    vencidasPrimero(lista)
    expect(lista.map((i) => i.id)).toEqual(['a', 'b'])
  })
})

describe('resumenDeInvitaciones', () => {
  test('sin vencidas, solo el total', () => {
    expect(resumenDeInvitaciones(2, 0)).toEqual({
      detalle: '2',
      hablado: '2 invitaciones pendientes',
    })
    expect(resumenDeInvitaciones(1, 0)).toEqual({ detalle: '1', hablado: '1 invitación pendiente' })
  })

  test('con vencidas, las cuenta aparte', () => {
    expect(resumenDeInvitaciones(2, 1)).toEqual({
      detalle: '2 · 1 vencida',
      hablado: '2 invitaciones pendientes, 1 vencida',
    })
    expect(resumenDeInvitaciones(3, 2)).toEqual({
      detalle: '3 · 2 vencidas',
      hablado: '3 invitaciones pendientes, 2 vencidas',
    })
  })
})
