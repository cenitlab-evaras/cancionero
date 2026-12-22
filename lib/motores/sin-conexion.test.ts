import { describe, expect, test } from 'vitest'
import {
  armarMisaSinConexion,
  esMisaParaGuardar,
  guardadasVigentes,
  leerGuardadas,
  type MisaSinConexion,
} from './sin-conexion'

const misa = {
  id: 'm1',
  nombre: 'Misa del domingo',
  fecha: '2026-12-27',
  celebracion: 'Sagrada Familia',
  lugar: null,
  cantos: [
    { id: 'f1', cantoId: 'c1', titulo: 'Pescador', autor: 'Gabaráin', tonalidadOriginal: 'C', momentoNombre: 'Entrada', tonoDeMisa: 2 },
    { id: 'f2', cantoId: 'c2', titulo: 'Santo', autor: null, tonalidadOriginal: null, momentoNombre: 'Santo', tonoDeMisa: null },
    { id: 'f3', cantoId: 'c3', titulo: 'Sin acceso', autor: null, tonalidadOriginal: 'D', momentoNombre: 'Salida', tonoDeMisa: null },
  ],
}

describe('armarMisaSinConexion', () => {
  const paquete = armarMisaSinConexion({
    misa,
    cifrados: new Map([
      ['c1', '[C]Tú has ve[G]nido'],
      ['c2', '[Am]Santo, [E]santo'],
    ]),
    personales: new Map([
      ['c1', 5],
      ['c2', -1],
    ]),
    mostrarAcordes: true,
    latina: false,
    tamanoLetra: 20,
    ahora: '2026-12-22T20:00:00.000Z',
  })

  test('manda el tono fijado por el director por sobre el personal', () => {
    expect(paquete.cantos[0]).toMatchObject({ titulo: 'Pescador', tono: 'D', cifrado: '[D]Tú has ve[A]nido' })
  })

  test('sin tono fijado, usa el personal', () => {
    expect(paquete.cantos[1]).toMatchObject({ tono: null, cifrado: '[G#m]Santo, [D#]santo' })
  })

  test('un canto sin cifrado (la RLS no lo dejó pasar) no se guarda', () => {
    expect(paquete.cantos.map((c) => c.filaId)).toEqual(['f1', 'f2'])
  })

  test('lleva lo necesario para leer sin red, y nada más', () => {
    expect(paquete).toMatchObject({
      version: 1,
      misaId: 'm1',
      nombre: 'Misa del domingo',
      fecha: '2026-12-27',
      celebracion: 'Sagrada Familia',
      guardadaEn: '2026-12-22T20:00:00.000Z',
      mostrarAcordes: true,
      tamanoLetra: 20,
    })
    expect(paquete.cantos[0]).toEqual({
      filaId: 'f1',
      titulo: 'Pescador',
      autor: 'Gabaráin',
      momento: 'Entrada',
      tono: 'D',
      cifrado: '[D]Tú has ve[A]nido',
    })
  })
})

describe('esMisaParaGuardar', () => {
  test('la de hoy y las que vienen, sí; las pasadas y sin fecha, no', () => {
    expect(esMisaParaGuardar('2026-12-22', '2026-12-22')).toBe(true)
    expect(esMisaParaGuardar('2026-12-27', '2026-12-22')).toBe(true)
    expect(esMisaParaGuardar('2026-12-21', '2026-12-22')).toBe(false)
    expect(esMisaParaGuardar(null, '2026-12-22')).toBe(false)
  })
})

const guardada = (misaId: string, fecha: string, guardadaEn = '2026-12-22T10:00:00.000Z'): MisaSinConexion => ({
  version: 1,
  misaId,
  nombre: misaId,
  fecha,
  celebracion: null,
  lugar: null,
  guardadaEn,
  mostrarAcordes: true,
  latina: false,
  tamanoLetra: 20,
  cantos: [],
})

describe('guardadasVigentes', () => {
  test('descarta las que ya pasaron y ordena de la más próxima a la más lejana', () => {
    const r = guardadasVigentes(
      [guardada('b', '2027-01-03'), guardada('vieja', '2026-12-20'), guardada('a', '2026-12-27')],
      '2026-12-22'
    )
    expect(r.map((g) => g.misaId)).toEqual(['a', 'b'])
  })

  test('de la misma misa queda solo la guardada más reciente', () => {
    const r = guardadasVigentes(
      [guardada('a', '2026-12-27', '2026-12-22T10:00:00.000Z'), guardada('a', '2026-12-27', '2026-12-23T10:00:00.000Z')],
      '2026-12-22'
    )
    expect(r).toHaveLength(1)
    expect(r[0].guardadaEn).toBe('2026-12-23T10:00:00.000Z')
  })

  test('guarda a lo más tres: las más próximas', () => {
    const r = guardadasVigentes(
      ['2027-01-10', '2026-12-27', '2027-01-03', '2027-01-17'].map((f) => guardada(f, f)),
      '2026-12-22'
    )
    expect(r.map((g) => g.misaId)).toEqual(['2026-12-27', '2027-01-03', '2027-01-10'])
  })
})

describe('leerGuardadas', () => {
  test('lo que no es una lista de misas válidas se ignora sin romper', () => {
    expect(leerGuardadas(null)).toEqual([])
    expect(leerGuardadas('no json')).toEqual([])
    expect(leerGuardadas('{"version":1}')).toEqual([])
    const valida = guardada('a', '2026-12-27')
    const r = leerGuardadas(JSON.stringify([valida, { version: 2 }, { ...valida, cantos: 'x' }]))
    expect(r).toEqual([valida])
  })
})
