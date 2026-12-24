import { describe, expect, it } from 'vitest'
import { enlaceDeQr, estadoDeQr, normalizarNombreQr, vencimientoQr } from './invitacion-qr'

const ahora = new Date('2026-12-24T12:00:00Z')

describe('estadoDeQr', () => {
  const base = { expiraEn: '2026-12-31T12:00:00Z', usadaEn: null, anuladaEn: null }
  it('pendiente mientras no venza', () => expect(estadoDeQr(base, ahora)).toBe('pendiente'))
  it('vencido justo al cumplirse el plazo', () =>
    expect(estadoDeQr({ ...base, expiraEn: ahora.toISOString() }, ahora)).toBe('vencido'))
  it('anulado', () => expect(estadoDeQr({ ...base, anuladaEn: '2026-12-25T00:00:00Z' }, ahora)).toBe('anulado'))
  it('usado gana aunque después venza o se anule', () =>
    expect(estadoDeQr({ expiraEn: '2026-12-01T00:00:00Z', usadaEn: '2026-11-30T00:00:00Z', anuladaEn: '2026-12-02T00:00:00Z' }, ahora)).toBe('usado'))
})

describe('vencimientoQr', () => {
  it('7 días después', () => expect(vencimientoQr(ahora)).toBe('2026-12-31T12:00:00.000Z'))
})

describe('normalizarNombreQr', () => {
  it('limpia espacios', () => expect(normalizarNombreQr('  María   José ')).toBe('María José'))
  it('rechaza vacío y largo', () => {
    expect(normalizarNombreQr('   ')).toBeNull()
    expect(normalizarNombreQr('a'.repeat(81))).toBeNull()
  })
})

describe('enlaceDeQr', () => {
  it('arma el enlace sin barra doble', () =>
    expect(enlaceDeQr('https://cantoral.cenitlab.cl/', 'abc')).toBe('https://cantoral.cenitlab.cl/unirse?c=abc'))
  it('sin base no hay enlace', () => expect(enlaceDeQr(undefined, 'abc')).toBeNull())
})
