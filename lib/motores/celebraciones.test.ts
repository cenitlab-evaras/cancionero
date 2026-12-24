import { describe, expect, it } from 'vitest'
import { momentosDeMisa, ofrecerEnMomentosPropios, ordenarParaCelebracion, pendientesDeCelebracion } from './celebraciones'

const momentos = [
  { id: 'e', nombre: 'Entrada', orden: 10, celebracion: null },
  { id: 'en', nombre: 'Entrada de los novios', orden: 5, celebracion: 'matrimonio' },
  { id: 'ra', nombre: 'Rito del agua', orden: 45, celebracion: 'bautizo' },
  { id: 'c', nombre: 'Comunión', orden: 90, celebracion: null },
]

describe('momentosDeMisa', () => {
  it('una misa de siempre no ve los propios', () => {
    expect(momentosDeMisa(momentos, null).map((m) => m.id)).toEqual(['e', 'c'])
  })
  it('matrimonio suma los suyos, en orden, y no los de bautizo', () => {
    expect(momentosDeMisa(momentos, 'matrimonio').map((m) => m.id)).toEqual(['en', 'e', 'c'])
  })
})

describe('ordenarParaCelebracion', () => {
  it('los marcados primero, sin perder el orden interno', () => {
    const cantos = [{ cantoId: 'a' }, { cantoId: 'b' }, { cantoId: 'c' }, { cantoId: 'd' }]
    expect(ordenarParaCelebracion(cantos, new Set(['d', 'b'])).map((c) => c.cantoId)).toEqual(['b', 'd', 'a', 'c'])
  })
})

describe('pendientesDeCelebracion', () => {
  it('cuenta personas distintas por canto y celebración, lo más pedido primero', () => {
    const r = pendientesDeCelebracion([
      { cantoId: 'a', titulo: 'Alfa', celebracion: 'matrimonio', perfilId: 'p1', nombre: 'Ana' },
      { cantoId: 'a', titulo: 'Alfa', celebracion: 'matrimonio', perfilId: 'p2', nombre: 'Beto' },
      { cantoId: 'a', titulo: 'Alfa', celebracion: 'bautizo', perfilId: 'p1', nombre: 'Ana' },
      { cantoId: 'b', titulo: 'Beta', celebracion: 'matrimonio', perfilId: 'p1', nombre: null },
      { cantoId: 'b', titulo: 'Beta', celebracion: 'matrimonio', perfilId: 'p1', nombre: null },
    ])
    expect(r.map((g) => [g.titulo, g.celebracion, g.cuantos])).toEqual([
      ['Alfa', 'matrimonio', 2],
      ['Alfa', 'bautizo', 1],
      ['Beta', 'matrimonio', 1],
    ])
    expect(r[0].quienes).toEqual(['Ana', 'Beto'])
  })
})

describe('ofrecerEnMomentosPropios', () => {
  const d = (id: string, momentoId: string, momentoNombre: string, momentoOrden: number) => ({ id, titulo: id, momentoId, momentoNombre, momentoOrden })
  const disponibles = [d('ave', 'c', 'Comunión', 90), d('alma', 'c', 'Comunión', 90), d('otro', 'e', 'Entrada', 10)]
  const propios = [momentos[1]]

  it('los marcados también se ofrecen en cada momento propio, en orden litúrgico', () => {
    const r = ofrecerEnMomentosPropios(disponibles, propios, new Set(['ave', 'alma']))
    expect(r.map((c) => `${c.momentoNombre}:${c.id}`)).toEqual([
      'Entrada de los novios:alma',
      'Entrada de los novios:ave',
      'Entrada:otro',
      'Comunión:ave',
      'Comunión:alma',
    ])
    expect(r[0].momentoId).toBe('en')
  })
  it('no duplica el que ya tenía ese momento en su ficha', () => {
    const r = ofrecerEnMomentosPropios([...disponibles, d('ave', 'en', 'Entrada de los novios', 5)], propios, new Set(['ave']))
    expect(r.filter((c) => c.id === 'ave' && c.momentoId === 'en')).toHaveLength(1)
  })
  it('sin marcados, nada nuevo', () => {
    expect(ofrecerEnMomentosPropios(disponibles, propios, new Set())).toHaveLength(3)
  })
})
