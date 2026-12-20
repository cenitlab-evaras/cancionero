import { describe, expect, test } from 'vitest'
import { agendaDeLaLista, agruparMisas, elegirMisaDeMiembro, misaDeInicio } from './agenda'
import { misasPorDelante } from './inicio'

/**
 * Agrupar las misas por lo que el director pregunta el domingo.
 *
 * La lista venía ordenada por fecha descendente y sin distinguir nada: la misa
 * del 20 de septiembre —que todavía no ocurrió— se veía igual que la del 3 de
 * mayo, y aparecía primero sólo por ser la más lejana en el futuro. Para
 * encontrar «la próxima» había que leer las seis fechas y compararlas de
 * memoria.
 *
 * El criterio de qué ya ocurrió es el MISMO que el del historial (§17): fecha
 * declarada y no futura. Si acá dijéramos otra cosa, el mismo domingo contaría
 * como cantado en una pantalla y como pendiente en la otra.
 */

const misa = (nombre: string, fecha: string | null) => ({ nombre, fecha })

describe('agruparMisas', () => {
  test('lo que viene va primero, y lo más próximo arriba', () => {
    const r = agruparMisas(
      [misa('lejana', '2026-12-25'), misa('próxima', '2026-09-06')],
      '2026-09-02'
    )
    // Ascendente: la próxima es la que hay que preparar.
    expect(r.proximas.map((c) => c.nombre)).toEqual(['próxima', 'lejana'])
  })

  test('lo ya cantado va después, y lo más reciente arriba', () => {
    const r = agruparMisas(
      [misa('vieja', '2026-05-03'), misa('reciente', '2026-08-30')],
      '2026-09-02'
    )
    expect(r.pasadas.map((c) => c.nombre)).toEqual(['reciente', 'vieja'])
  })

  test('la de hoy cuenta como ocurrida, igual que en el historial', () => {
    // §17 decidió «fecha declarada y ya pasada». Si acá la tratáramos como
    // pendiente, el mismo domingo diría dos cosas distintas según la pantalla.
    const r = agruparMisas([misa('la de hoy', '2026-09-02')], '2026-09-02')
    expect(r.pasadas.map((c) => c.nombre)).toEqual(['la de hoy'])
    expect(r.proximas).toEqual([])
  })

  test('las listas sin fecha van aparte, no al fondo de las pasadas', () => {
    // Un ensayo sin fecha no es una misa vieja: no ocurrió ni está agendado.
    const r = agruparMisas(
      [misa('ensayo', null), misa('misa', '2026-08-30')],
      '2026-09-02'
    )
    expect(r.sinFecha.map((c) => c.nombre)).toEqual(['ensayo'])
    expect(r.pasadas.map((c) => c.nombre)).toEqual(['misa'])
  })

  test('reparte los tres grupos sin perder ni repetir ninguna', () => {
    const lista = [
      misa('a', '2026-12-25'),
      misa('b', '2026-09-06'),
      misa('c', '2026-09-02'),
      misa('d', '2026-05-03'),
      misa('e', null),
    ]
    const r = agruparMisas(lista, '2026-09-02')
    const total = [...r.proximas, ...r.pasadas, ...r.sinFecha]
    expect(total).toHaveLength(lista.length)
    expect(new Set(total.map((c) => c.nombre)).size).toBe(lista.length)
  })

  test('no muta la lista que recibe', () => {
    const lista = [misa('a', '2026-05-03'), misa('b', '2026-12-25')]
    agruparMisas(lista, '2026-09-02')
    expect(lista.map((c) => c.nombre)).toEqual(['a', 'b'])
  })

  test('una lista vacía devuelve los tres grupos vacíos, no undefined', () => {
    const r = agruparMisas([], '2026-09-02')
    expect(r).toEqual({ proximas: [], pasadas: [], sinFecha: [] })
  })
})

/**
 * La misa que muestra Inicio (rediseño 2026-10-17).
 *
 * `agruparMisas` cuenta la misa de HOY como ya ocurrida —es el criterio del
 * historial, y tiene que seguir siéndolo—. Pero Inicio contesta otra pregunta:
 * «qué cantamos ahora». El domingo a las 11:50 la misa de las 12 es la que hay
 * que mostrar, no la del domingo siguiente.
 */
describe('misaDeInicio', () => {
  test('la de hoy gana a la próxima', () => {
    const r = misaDeInicio(
      [misa('siguiente', '2026-10-25'), misa('hoy', '2026-10-18')],
      '2026-10-18'
    )
    expect(r?.nombre).toBe('hoy')
  })

  test('sin misa hoy, la más próxima', () => {
    const r = misaDeInicio(
      [misa('lejana', '2026-12-25'), misa('próxima', '2026-10-25'), misa('pasada', '2026-10-11')],
      '2026-10-18'
    )
    expect(r?.nombre).toBe('próxima')
  })

  test('una lista sin fecha no es la próxima misa', () => {
    expect(misaDeInicio([misa('lista', null), misa('pasada', '2026-10-11')], '2026-10-18')).toBeNull()
  })

  test('con dos misas hoy, la primera de la lista (el orden lo decide quien llama)', () => {
    const r = misaDeInicio([misa('a', '2026-10-18'), misa('b', '2026-10-18')], '2026-10-18')
    expect(r?.nombre).toBe('a')
  })
})

/**
 * La misa de «Mi misa» (2026-11-25): la decisión del dueño es mostrar la misa A
 * LA QUE VA, no siempre la próxima del coro.
 */
describe('elegirMisaDeMiembro', () => {
  const misas = [
    { id: 'a', fecha: '2026-11-29' },
    { id: 'b', fecha: '2026-12-06' },
  ]

  test('prefiere la próxima misa en la que estoy inscrito', () => {
    expect(elegirMisaDeMiembro(misas, ['b'], '2026-11-25')?.id).toBe('b')
  })

  test('sin inscripción, la próxima del coro', () => {
    expect(elegirMisaDeMiembro(misas, [], '2026-11-25')?.id).toBe('a')
  })

  test('si la inscrita es la más próxima, es la misma', () => {
    expect(elegirMisaDeMiembro(misas, ['a'], '2026-11-25')?.id).toBe('a')
  })

  test('una inscripción a una misa que ya pasó no gana a la próxima', () => {
    expect(elegirMisaDeMiembro(misas, ['a'], '2026-12-01')?.id).toBe('b')
  })
})

describe('agendaDeLaLista', () => {
  const hoy = '2026-12-20'
  const lista = [
    misa('vieja', '2026-12-13'),
    misa('de hoy', '2026-12-20'),
    misa('próxima', '2026-12-27'),
    misa('ensayo', null),
  ]

  test('la misa de hoy va primera entre las próximas, no entre las celebradas', () => {
    const agenda = agendaDeLaLista(lista, hoy)
    expect(agenda.proximas.map((m) => m.nombre)).toEqual(['de hoy', 'próxima'])
    expect(agenda.pasadas.map((m) => m.nombre)).toEqual(['vieja'])
    expect(agenda.sinFecha.map((m) => m.nombre)).toEqual(['ensayo'])
  })

  test('el historial no cambia: agruparMisas sigue contando la de hoy como ocurrida', () => {
    expect(agruparMisas(lista, hoy).pasadas.map((m) => m.nombre)).toEqual(['de hoy', 'vieja'])
  })

  test('cuenta igual que «N misas por delante» de Hoy', () => {
    expect(agendaDeLaLista(lista, hoy).proximas.length).toBe(
      misasPorDelante(agruparMisas(lista, hoy).proximas, misaDeInicio(lista, hoy), hoy)
    )
  })
})
