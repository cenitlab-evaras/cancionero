import { describe, expect, test } from 'vitest'
import {
  agrupar,
  cubetas,
  diasDeSaldo,
  enPeriodo,
  estadoDelTope,
  mensajeDeBloqueo,
  mensajeDeCupo,
  nombreDelPeriodo,
  periodo,
  porPersona,
  resumen,
  ritmoDeLaSemana,
  ritmoDelMes,
  topePorCubeta,
  totales,
  type FilaConsumo,
} from './gasto-ia'

// Diciembre en Chile es horario de verano: UTC−03:00.
// 2026-12-25 es viernes; su lunes es el 21.
const fila = (creadoEn: string, costoUsd: number, perfilId: string | null = 'ana'): FilaConsumo => ({
  creadoEn,
  costoUsd,
  perfilId,
})

describe('periodo — la ventana que elige el selector', () => {
  test('Día: hoy, en barras por hora', () => {
    expect(periodo('dia', '2026-12-25')).toEqual({ tipo: 'dia', desde: '2026-12-25', hasta: '2026-12-25', escala: 'hora' })
  })

  test('Semana: de lunes a domingo, por día', () => {
    expect(periodo('semana', '2026-12-25')).toMatchObject({ desde: '2026-12-21', hasta: '2026-12-27', escala: 'dia' })
    // Un domingo pertenece a la semana que empezó el lunes anterior.
    expect(periodo('semana', '2026-12-27')).toMatchObject({ desde: '2026-12-21', hasta: '2026-12-27' })
  })

  test('Mes: del 1 al último día, por día (febrero bisiesto incluido)', () => {
    expect(periodo('mes', '2026-12-25')).toMatchObject({ desde: '2026-12-01', hasta: '2026-12-31', escala: 'dia' })
    expect(periodo('mes', '2028-02-10')).toMatchObject({ desde: '2028-02-01', hasta: '2028-02-29' })
  })

  test('Año: enero a diciembre, por mes', () => {
    expect(periodo('año', '2026-12-25')).toMatchObject({ desde: '2026-01-01', hasta: '2026-12-31', escala: 'mes' })
  })

  test('Rango: la escala crece con el largo; al revés se da vuelta; inválido cae en el mes', () => {
    expect(periodo('rango', '2026-12-25', { desde: '2026-12-01', hasta: '2026-12-20' })).toMatchObject({ escala: 'dia' })
    expect(periodo('rango', '2026-12-25', { desde: '2026-08-01', hasta: '2026-12-20' })).toMatchObject({ escala: 'semana' })
    expect(periodo('rango', '2026-12-25', { desde: '2025-01-01', hasta: '2026-12-20' })).toMatchObject({ escala: 'mes' })
    expect(periodo('rango', '2026-12-25', { desde: '2026-12-20', hasta: '2026-12-01' })).toMatchObject({
      desde: '2026-12-01',
      hasta: '2026-12-20',
    })
    expect(periodo('rango', '2026-12-25', { desde: 'ayer', hasta: '' })).toMatchObject({
      tipo: 'mes',
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
  })
})

describe('cubetas — todas las barras de la ventana, aunque estén vacías', () => {
  test('24 horas, 7 días, días del mes y 12 meses', () => {
    expect(cubetas(periodo('dia', '2026-12-25'))).toHaveLength(24)
    expect(cubetas(periodo('semana', '2026-12-25')).map((c) => c.clave)).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ])
    expect(cubetas(periodo('mes', '2026-02-10'))).toHaveLength(28)
    const meses = cubetas(periodo('año', '2026-06-01'))
    expect(meses).toHaveLength(12)
    expect(meses[0]).toEqual({ clave: '2026-01', etiqueta: 'ene' })
  })

  test('las semanas de un rango empiezan en lunes', () => {
    const s = cubetas({ tipo: 'rango', desde: '2026-12-03', hasta: '2026-12-25', escala: 'semana' })
    expect(s.map((c) => c.clave)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'])
  })
})

describe('agrupar — el día lo decide Chile, no UTC', () => {
  const filas = [
    fila('2026-12-25T02:30:00Z', 0.01), // 24-dic 23:30 en Chile
    fila('2026-12-25T03:30:00Z', 0.02), // 25-dic 00:30
    fila('2026-12-25T15:00:00Z', 0.03), // 25-dic 12:00
    fila('2026-12-01T03:00:00Z', 0.5), //  1-dic 00:00
    fila('2026-12-01T02:59:00Z', 9), //   30-nov: fuera del mes
  ]

  test('por día en el mes', () => {
    const g = agrupar(filas, periodo('mes', '2026-12-25'))
    const de = (clave: string) => g.find((b) => b.clave === clave)!
    expect(de('2026-12-24')).toMatchObject({ costoUsd: 0.01, pedidos: 1 })
    expect(de('2026-12-25').costoUsd).toBeCloseTo(0.05, 10)
    expect(de('2026-12-25').pedidos).toBe(2)
    expect(de('2026-12-01').costoUsd).toBe(0.5)
    expect(g.reduce((s, b) => s + b.costoUsd, 0)).toBeCloseTo(0.56, 10)
  })

  test('por hora en el día', () => {
    const g = agrupar(filas, periodo('dia', '2026-12-25'))
    expect(g.find((b) => b.clave === '00')!.costoUsd).toBe(0.02)
    expect(g.find((b) => b.clave === '12')!.costoUsd).toBe(0.03)
    expect(g.reduce((s, b) => s + b.pedidos, 0)).toBe(2)
  })

  test('por mes en el año', () => {
    const g = agrupar(filas, periodo('año', '2026-12-25'))
    expect(g.find((b) => b.clave === '2026-11')!.costoUsd).toBe(9)
    expect(g.find((b) => b.clave === '2026-12')!.pedidos).toBe(4)
  })

  test('enPeriodo deja solo las filas de la ventana', () => {
    expect(enPeriodo(filas, periodo('mes', '2026-12-25'))).toHaveLength(4)
  })
})

describe('resumen, porPersona y totales', () => {
  const filas = [
    fila('2026-12-25T15:00:00Z', 0.03, 'ana'),
    fila('2026-12-24T15:00:00Z', 0.01, 'luis'),
    fila('2026-12-22T15:00:00Z', 0.02, 'ana'),
    fila('2026-12-10T15:00:00Z', 0.1, null),
    fila('2026-11-30T15:00:00Z', 1, 'ana'),
  ]

  test('resumen: pedidos, total y costo medio; vacío sin dividir por cero', () => {
    expect(resumen(filas.slice(0, 3))).toEqual({ pedidos: 3, costoUsd: 0.06, costoMedioUsd: 0.02 })
    expect(resumen([])).toEqual({ pedidos: 0, costoUsd: 0, costoMedioUsd: null })
  })

  test('porPersona: de mayor a menor gasto; sin perfil queda como null', () => {
    const p = porPersona(filas.slice(0, 4))
    expect(p.map((x) => x.perfilId)).toEqual([null, 'ana', 'luis'])
    expect(p[1]).toMatchObject({ pedidos: 2 })
    expect(p[1].costoUsd).toBeCloseTo(0.05, 10)
  })

  test('totales: hoy, esta semana (desde el lunes) y este mes', () => {
    const t = totales(filas, '2026-12-25')
    expect(t.hoy).toBe(0.03)
    expect(t.semana).toBeCloseTo(0.06, 10)
    expect(t.mes).toBeCloseTo(0.16, 10)
  })
})

describe('ritmo, proyección y saldo', () => {
  test('al ritmo de este mes: gasto ÷ días corridos × días del mes', () => {
    const r = ritmoDelMes(0.5, '2026-12-10')
    expect(r.diario).toBeCloseTo(0.05, 10)
    expect(r.proyeccionFinDeMes).toBeCloseTo(1.55, 10)
    expect(r).toMatchObject({ diaDelMes: 10, diasDelMes: 31 })
  })

  test('al ritmo de esta semana: gasto ÷ días corridos desde el lunes × 7', () => {
    // 2026-12-24 es jueves: cuarto día de la semana.
    const r = ritmoDeLaSemana(0.4, '2026-12-24')
    expect(r.diario).toBeCloseTo(0.1, 10)
    expect(r.proyeccionFinDeSemana).toBeCloseTo(0.7, 10)
    expect(r.diaDeLaSemana).toBe(4)
    expect(ritmoDeLaSemana(0.4, '2026-12-27').diaDeLaSemana).toBe(7) // domingo
  })

  test('el saldo alcanza para ~N días (hacia abajo); sin ritmo o sin saldo, no se sabe', () => {
    expect(diasDeSaldo(3.31, 0.05)).toBe(66)
    expect(diasDeSaldo(3.31, 0)).toBeNull()
    expect(diasDeSaldo(null, 0.05)).toBeNull()
    expect(diasDeSaldo(0, 0.05)).toBe(0)
  })
})

describe('estadoDelTope — el aviso al porcentaje y el tope', () => {
  test('normal, aviso y alcanzado (igual que la base: gasto ≥ tope)', () => {
    expect(estadoDelTope(0.5, 1, 80)).toEqual({ porcentaje: 50, nivel: 'normal' })
    expect(estadoDelTope(0.8, 1, 80)).toEqual({ porcentaje: 80, nivel: 'aviso' })
    expect(estadoDelTope(1, 1, 80)).toEqual({ porcentaje: 100, nivel: 'alcanzado' })
    expect(estadoDelTope(1.4, 1, 80).porcentaje).toBe(140)
  })

  test('tope cero: alcanzado desde el principio', () => {
    expect(estadoDelTope(0, 0, 80).nivel).toBe('alcanzado')
  })
})

describe('topePorCubeta — la línea del gráfico', () => {
  const aj = { topeSemanalUsd: 1, topeMensualUsd: null as number | null, topeDiarioUsd: null as number | null }

  test('por semana, el tope semanal; por día, su séptima parte como referencia', () => {
    expect(topePorCubeta('semana', aj)).toEqual({ valor: 1, etiqueta: 'Tope semanal' })
    const dia = topePorCubeta('dia', aj)!
    expect(dia.valor).toBeCloseTo(1 / 7, 10)
    expect(dia.etiqueta).toBe('Tope semanal ÷ 7')
  })

  test('con tope diario, la barra diaria se mide contra él', () => {
    expect(topePorCubeta('dia', { ...aj, topeDiarioUsd: 0.1 })).toEqual({ valor: 0.1, etiqueta: 'Tope diario' })
  })

  test('por mes, solo si hay tope mensual; por hora, sin línea', () => {
    expect(topePorCubeta('mes', aj)).toBeNull()
    expect(topePorCubeta('mes', { ...aj, topeMensualUsd: 3 })).toEqual({ valor: 3, etiqueta: 'Tope mensual' })
    expect(topePorCubeta('hora', aj)).toBeNull()
  })
})

describe('mensajes al usuario', () => {
  test('tope del mes: vuelve el 1 del mes siguiente (diciembre pasa a enero)', () => {
    expect(mensajeDeBloqueo('tope_mensual', '2026-12-25')).toBe(
      'La IA del coro llegó a su tope de este mes. Vuelve el 1 de enero.'
    )
    expect(mensajeDeBloqueo('tope_mensual', '2027-03-02')).toBe(
      'La IA del coro llegó a su tope de este mes. Vuelve el 1 de abril.'
    )
  })

  test('tope de la semana: vuelve el lunes', () => {
    expect(mensajeDeBloqueo('tope_semanal', '2026-12-25')).toBe(
      'La IA del coro llegó a su tope de esta semana. Vuelve el lunes.'
    )
  })

  test('tope de hoy y pausa', () => {
    expect(mensajeDeBloqueo('tope_diario', '2026-12-25')).toBe('La IA del coro llegó a su tope de hoy. Vuelve mañana.')
    expect(mensajeDeBloqueo('ia_apagada', '2026-12-25')).toBe('La IA está en pausa.')
  })

  test('el cupo por persona dice el número del ajuste', () => {
    expect(mensajeDeCupo(10)).toBe('Ya armaste 10 widgets hoy. Mañana puedes seguir.')
    expect(mensajeDeCupo(1)).toBe('Ya armaste 1 widget hoy. Mañana puedes seguir.')
    expect(mensajeDeCupo(0)).toBe('Por ahora no se pueden armar widgets con IA.')
  })
})

describe('nombreDelPeriodo — el título del gráfico', () => {
  test('cada tipo con su nombre corto', () => {
    expect(nombreDelPeriodo(periodo('dia', '2026-12-25'))).toBe('25 dic 2026, por hora')
    expect(nombreDelPeriodo(periodo('semana', '2026-12-25'))).toBe('Semana del 21 al 27 dic')
    expect(nombreDelPeriodo(periodo('semana', '2026-12-31'))).toBe('Semana del 28 dic al 3 ene')
    expect(nombreDelPeriodo(periodo('mes', '2026-12-25'))).toBe('Diciembre 2026')
    expect(nombreDelPeriodo(periodo('año', '2026-12-25'))).toBe('2026, por mes')
    expect(nombreDelPeriodo(periodo('rango', '2026-12-25', { desde: '2026-11-03', hasta: '2026-12-20' }))).toBe(
      '3 nov 2026 – 20 dic 2026, por día'
    )
  })
})
