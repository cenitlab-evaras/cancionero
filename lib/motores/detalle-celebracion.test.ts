import { describe, expect, test } from 'vitest'
import {
  agruparPorMomento,
  avataresDeAnotados,
  conMayuscula,
  nombreDeNivel,
  pestanaDe,
  resumenDeAportes,
  textoDeAporte,
  textoFichaQuienVa,
  textoDeNivel,
} from './detalle-celebracion'

/**
 * El detalle de una celebración, dirección C «Pestañas» (2026-12-25): los
 * cinco íconos mudos pasan a fichas con texto, los cantos se agrupan por
 * momento y Quién va tiene su pestaña. Todo eso es texto calculado al leer.
 */

describe('textoDeNivel', () => {
  test('alta: cuántos de cuántos sin cantar', () => {
    expect(textoDeNivel({ nivel: 'alta', enEnsayo: 2, sinCantar: 1, total: 8 })).toBe('Alta · 1 de 8 sin cantar')
  })
  test('media: cuántos de cuántos en ensayo', () => {
    expect(textoDeNivel({ nivel: 'media', enEnsayo: 2, sinCantar: 0, total: 8 })).toBe('Media · 2 de 8 en ensayo')
  })
  test('baja: nada en ensayo', () => {
    expect(textoDeNivel({ nivel: 'baja', enEnsayo: 0, sinCantar: 0, total: 1 })).toBe('Baja · nada en ensayo')
  })
})

describe('nombreDeNivel', () => {
  test('con mayúscula inicial', () => {
    expect(nombreDeNivel('baja')).toBe('Baja')
    expect(nombreDeNivel('media')).toBe('Media')
    expect(nombreDeNivel('alta')).toBe('Alta')
  })
})

describe('resumenDeAportes', () => {
  test('cuántos cantan, tocan y van sin decir cómo', () => {
    expect(
      resumenDeAportes([
        { aporte: 'vocal' },
        { aporte: 'instrumental' },
        { aporte: 'vocal' },
      ])
    ).toBe('2 cantan · 1 toca')
    expect(resumenDeAportes([{ aporte: 'vocal' }, { aporte: 'asistencia' }, { aporte: 'asistencia' }])).toBe(
      '1 canta · 2 van'
    )
    expect(resumenDeAportes([{ aporte: 'instrumental' }, { aporte: 'instrumental' }])).toBe('2 tocan')
  })
  test('nadie: cadena vacía', () => {
    expect(resumenDeAportes([])).toBe('')
  })
})

describe('avataresDeAnotados', () => {
  const inscritos = [
    { perfilId: 'a', nombre: 'Marta Díaz', aporte: 'vocal' as const, instrumento: null },
    { perfilId: 'b', nombre: 'Javier Rojas', aporte: 'instrumental' as const, instrumento: 'guitarra' },
    { perfilId: 'c', nombre: 'Camila Soto', aporte: 'vocal' as const, instrumento: null },
  ]
  const fichas = [
    { perfilId: 'a', tesitura: 'soprano' },
    { perfilId: 'b', tesitura: 'tenor' },
    { perfilId: 'c', tesitura: 'mezzosoprano' },
  ]

  test('iniciales y la cuerda de quien canta; quien toca va en neutro', () => {
    const r = avataresDeAnotados(inscritos, fichas, null)
    expect(r.visibles).toEqual([
      { perfilId: 'a', iniciales: 'MD', nombre: 'Marta Díaz', cuerda: 'soprano' },
      { perfilId: 'b', iniciales: 'JR', nombre: 'Javier Rojas', cuerda: null },
      { perfilId: 'c', iniciales: 'CS', nombre: 'Camila Soto', cuerda: 'contralto' },
    ])
    expect(r.resto).toBe(0)
  })

  test('sin ficha visible, la cuerda queda en null', () => {
    const r = avataresDeAnotados(inscritos, [], null)
    expect(r.visibles.map((v) => v.cuerda)).toEqual([null, null, null])
  })

  test('quien pregunta va primero', () => {
    const r = avataresDeAnotados(inscritos, fichas, 'c')
    expect(r.visibles.map((v) => v.perfilId)).toEqual(['c', 'a', 'b'])
  })

  test('hasta el máximo, y el resto como cuenta', () => {
    const muchos = Array.from({ length: 6 }, (_, i) => ({
      perfilId: `p${i}`,
      nombre: `Persona ${i}`,
      aporte: 'vocal' as const,
      instrumento: null,
    }))
    const r = avataresDeAnotados(muchos, [], null, 4)
    expect(r.visibles).toHaveLength(4)
    expect(r.resto).toBe(2)
  })
})

describe('conMayuscula', () => {
  test('la fecha larga empieza con mayúscula', () => {
    expect(conMayuscula('domingo 27 de diciembre')).toBe('Domingo 27 de diciembre')
    expect(conMayuscula('')).toBe('')
  })
})

describe('agruparPorMomento', () => {
  test('los cantos seguidos del mismo momento van juntos, en el orden de la celebración', () => {
    const cantos = [
      { id: '1', momento: 'Entrada' },
      { id: '2', momento: 'Comunión' },
      { id: '3', momento: 'Comunión' },
      { id: '4', momento: 'Salida' },
    ]
    expect(agruparPorMomento(cantos)).toEqual([
      { momento: 'Entrada', cantos: [cantos[0]] },
      { momento: 'Comunión', cantos: [cantos[1], cantos[2]] },
      { momento: 'Salida', cantos: [cantos[3]] },
    ])
  })
  test('un momento que vuelve más adelante abre otro grupo: no se reordena la celebración', () => {
    const cantos = [
      { id: '1', momento: 'Comunión' },
      { id: '2', momento: 'Acción de gracias' },
      { id: '3', momento: 'Comunión' },
    ]
    expect(agruparPorMomento(cantos).map((g) => g.momento)).toEqual(['Comunión', 'Acción de gracias', 'Comunión'])
  })
  test('sin cantos, sin grupos', () => {
    expect(agruparPorMomento([])).toEqual([])
  })
})

describe('textoFichaQuienVa', () => {
  test('cuántos van, o que nadie se anotó', () => {
    expect(textoFichaQuienVa(3)).toBe('3 van')
    expect(textoFichaQuienVa(1)).toBe('1 va')
    expect(textoFichaQuienVa(0)).toBe('Nadie anotado')
  })
})

describe('textoDeAporte', () => {
  test('la voz de quien canta si se puede ver; si no, «Canta»', () => {
    expect(textoDeAporte({ aporte: 'vocal', instrumento: null }, 'soprano')).toBe('Soprano')
    expect(textoDeAporte({ aporte: 'vocal', instrumento: null }, null)).toBe('Canta')
  })
  test('el instrumento de quien toca, y «Va» para quien no dijo cómo', () => {
    expect(textoDeAporte({ aporte: 'instrumental', instrumento: 'guitarra' }, 'tenor')).toBe('Guitarra')
    expect(textoDeAporte({ aporte: 'asistencia', instrumento: null }, null)).toBe('Va')
  })
})

describe('pestanaDe', () => {
  test('la pestaña de la URL; cualquier otra cosa, Cantos', () => {
    expect(pestanaDe('lecturas')).toBe('lecturas')
    expect(pestanaDe('quien')).toBe('quien')
    expect(pestanaDe('cantos')).toBe('cantos')
    expect(pestanaDe(undefined)).toBe('cantos')
    expect(pestanaDe('otra')).toBe('cantos')
    expect(pestanaDe(['quien', 'lecturas'])).toBe('quien')
  })
})
