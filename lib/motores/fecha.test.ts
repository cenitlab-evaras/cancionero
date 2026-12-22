import { describe, expect, test } from 'vitest'
import {
  ZONA_DEL_CORO,
  cuandoFue,
  cuantoFalta,
  haceCuanto,
  fechaEnZona,
  fechaLarga,
  inicioDelDia,
  momentoExacto,
  moverDia,
  partesDeFecha,
} from './fecha'

/**
 * Qué día es "hoy" para el coro — el pendiente que §17.1-octies dejó declarado
 * en H13 y que el despliegue del 2026-09-02 activó.
 *
 * El motor de historial ya recibe `hoy` por parámetro y es puro. El punto sucio
 * era quién calcula ese string: `hoyISO()` usaba la zona del proceso, y el
 * contenedor de producción corre en UTC. Chile está 3 o 4 horas detrás, así que
 * todas las noches, entre las 20:00 y la medianoche, el servidor ya estaba en el
 * día siguiente: una misa agendada para mañana se contaba como ya cantada y
 * todos los "hace N días" salían corridos en uno.
 *
 * Estos tests fijan el comportamiento contra instantes concretos, no contra el
 * reloj: por eso `fechaEnZona` recibe el instante en vez de llamar a `new Date()`.
 */

describe('fechaEnZona', () => {
  test('a las 22:00 en Chile todavía es HOY, aunque en UTC ya sea mañana', () => {
    // 2026-09-03T02:00Z = 2026-09-02 22:00 en Santiago (UTC-4).
    const instante = new Date('2026-09-03T02:00:00Z')
    expect(instante.toISOString().slice(0, 10)).toBe('2026-09-03') // lo que decía UTC
    expect(fechaEnZona(instante)).toBe('2026-09-02') // lo que vive el coro
  })

  test('durante el día las dos zonas coinciden', () => {
    const instante = new Date('2026-09-02T18:00:00Z') // 14:00 en Santiago
    expect(fechaEnZona(instante)).toBe('2026-09-02')
  })

  test('respeta el horario de verano chileno (UTC-3 en enero)', () => {
    // 2026-01-15T02:00Z = 2026-01-14 23:00 en Santiago (UTC-3).
    const instante = new Date('2026-01-15T02:00:00Z')
    expect(fechaEnZona(instante)).toBe('2026-01-14')
  })

  test('a la medianoche pasada en Chile ya es el día nuevo', () => {
    // 2026-09-03T04:30Z = 2026-09-03 00:30 en Santiago.
    const instante = new Date('2026-09-03T04:30:00Z')
    expect(fechaEnZona(instante)).toBe('2026-09-03')
  })

  test('devuelve YYYY-MM-DD, el formato que comparan los motores', () => {
    // El motor compara fechas como strings (`e.fecha <= hoy`): si el formato
    // no fuese ISO, la comparación mentiría sin fallar.
    expect(fechaEnZona(new Date('2026-03-07T12:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  test('la zona es explícita y no depende del reloj del servidor', () => {
    expect(ZONA_DEL_CORO).toBe('America/Santiago')
    // Y se puede pedir otra, para no atar el motor a un solo coro.
    const instante = new Date('2026-09-03T02:00:00Z')
    expect(fechaEnZona(instante, 'UTC')).toBe('2026-09-03')
  })
})

/**
 * La fecha como se dice en el coro: «domingo 19 de octubre», no «2026-10-19».
 * Y cuánto falta, en palabras, para Inicio.
 */
describe('fechaLarga', () => {
  test('día de la semana, día y mes, sin año', () => {
    expect(fechaLarga('2026-10-19')).toBe('lunes 19 de octubre')
    expect(fechaLarga('2026-10-18')).toBe('domingo 18 de octubre')
  })

  test('no se corre de día por la zona del proceso (la fecha no tiene hora)', () => {
    expect(fechaLarga('2026-01-01')).toBe('jueves 1 de enero')
  })
})

describe('cuantoFalta', () => {
  test('hoy, mañana y en N días', () => {
    expect(cuantoFalta('2026-10-18', '2026-10-18')).toBe('Hoy')
    expect(cuantoFalta('2026-10-19', '2026-10-18')).toBe('Mañana')
    expect(cuantoFalta('2026-10-25', '2026-10-18')).toBe('En 7 días')
  })

  test('cruza meses y años sin contar mal', () => {
    expect(cuantoFalta('2026-11-01', '2026-10-31')).toBe('Mañana')
    expect(cuantoFalta('2027-01-02', '2026-12-31')).toBe('En 2 días')
  })

  test('lo que ya pasó no «falta»: devuelve null', () => {
    expect(cuantoFalta('2026-10-11', '2026-10-18')).toBeNull()
  })
})

describe('partesDeFecha', () => {
  test('día, mes corto y día de la semana corto, sin puntos', () => {
    expect(partesDeFecha('2026-11-28')).toEqual({ dia: '28', mes: 'nov', semana: 'sáb' })
  })

  test('no se corre de día por la zona del proceso', () => {
    expect(partesDeFecha('2026-01-01')).toEqual({ dia: '1', mes: 'ene', semana: 'jue' })
  })
})

describe('moverDia', () => {
  test('va y vuelve un día sin perderse en los bordes del mes', () => {
    expect(moverDia('2026-11-01', -1)).toBe('2026-10-31')
    expect(moverDia('2026-10-31', 1)).toBe('2026-11-01')
    expect(moverDia('2026-12-31', 1)).toBe('2027-01-01')
    expect(moverDia('2026-01-01', -1)).toBe('2025-12-31')
  })

  test('cruza el cambio de hora chileno sin correr el día', () => {
    // Chile pasa a horario de verano en la madrugada del primer domingo de
    // septiembre; sumar sobre una fecha local podía devolver el mismo día.
    expect(moverDia('2026-09-05', 1)).toBe('2026-09-06')
    expect(moverDia('2026-09-06', 1)).toBe('2026-09-07')
  })

  test('sin fecha no inventa una', () => {
    expect(moverDia('', 1)).toBe('')
  })
})

describe('haceCuanto', () => {
  const ahora = new Date('2026-12-20T15:00:00Z')
  const antes = (ms: number) => new Date(ahora.getTime() - ms).toISOString()
  const MIN = 60_000
  const HORA = 60 * MIN
  const DIA = 24 * HORA

  test('menos de un minuto (o un reloj adelantado) es «hace un momento»', () => {
    expect(haceCuanto(antes(30_000), ahora)).toBe('hace un momento')
    expect(haceCuanto(antes(-5 * MIN), ahora)).toBe('hace un momento')
  })

  test('minutos, horas y días, redondeando hacia abajo', () => {
    expect(haceCuanto(antes(MIN), ahora)).toBe('hace 1 min')
    expect(haceCuanto(antes(59 * MIN + 59_000), ahora)).toBe('hace 59 min')
    expect(haceCuanto(antes(HORA), ahora)).toBe('hace 1 h')
    expect(haceCuanto(antes(23 * HORA + 59 * MIN), ahora)).toBe('hace 23 h')
    expect(haceCuanto(antes(DIA), ahora)).toBe('hace 1 día')
    expect(haceCuanto(antes(29 * DIA), ahora)).toBe('hace 29 días')
  })

  test('desde los 30 días, en meses', () => {
    expect(haceCuanto(antes(30 * DIA), ahora)).toBe('hace 1 mes')
    expect(haceCuanto(antes(95 * DIA), ahora)).toBe('hace 3 meses')
  })
})

// Los esperados salen de Postgres (el trigger del tope diario):
// date_trunc('day', t at time zone 'America/Santiago') at time zone 'America/Santiago'.
describe('inicioDelDia', () => {
  const caso = (ahora: string, esperado: string) =>
    expect(inicioDelDia(new Date(ahora)).toISOString()).toBe(esperado)

  test('verano (UTC−3): la medianoche de Santiago son las 03:00 UTC', () => {
    caso('2026-12-22T12:00:00Z', '2026-12-22T03:00:00.000Z')
  })

  test('invierno (UTC−4): son las 04:00 UTC', () => {
    caso('2026-07-01T12:00:00Z', '2026-07-01T04:00:00.000Z')
  })

  test('de noche en Chile ya es otro día en UTC: sigue valiendo el día de Santiago', () => {
    caso('2026-12-22T02:30:00Z', '2026-12-21T03:00:00.000Z')
  })

  test('día en que termina el verano (5 abr 2026): ya rige UTC−4 a medianoche', () => {
    caso('2026-04-05T12:00:00Z', '2026-04-05T04:00:00.000Z')
    caso('2026-04-04T12:00:00Z', '2026-04-04T03:00:00.000Z')
  })

  test('día en que empieza el verano (6 sep 2026): la medianoche no existe y se usa el desfase de antes', () => {
    caso('2026-09-06T12:00:00Z', '2026-09-06T04:00:00.000Z')
    caso('2026-09-05T12:00:00Z', '2026-09-05T04:00:00.000Z')
  })

  test('el borde: justo en la medianoche ya es el día nuevo', () => {
    caso('2026-12-22T03:00:00Z', '2026-12-22T03:00:00.000Z')
    caso('2026-12-22T02:59:59Z', '2026-12-21T03:00:00.000Z')
  })
})

// Los comentarios con captura (2026-12-22): cuándo se mandó, en la hora del coro.
describe('cuandoFue', () => {
  // 22 dic 2026, 21:30 en Santiago (verano, UTC−03:00): en UTC ya es el 23.
  const ahora = new Date('2026-12-23T00:30:00Z')

  test('hoy y ayer llevan la hora de Santiago, en 24 h', () => {
    expect(cuandoFue('2026-12-22T15:10:43Z', ahora)).toBe('Hoy 12:10')
    expect(cuandoFue('2026-12-22T03:05:00Z', ahora)).toBe('Hoy 00:05')
    expect(cuandoFue('2026-12-21T23:03:00Z', ahora)).toBe('Ayer 20:03')
  })

  test('el día lo decide Santiago, no UTC', () => {
    // 02:30 UTC del 22 son las 23:30 del 21 en Chile: ayer, no hoy.
    expect(cuandoFue('2026-12-22T02:30:00Z', ahora)).toBe('Ayer 23:30')
  })

  test('antes de ayer, el día y el mes corto; otro año, también el año', () => {
    expect(cuandoFue('2026-12-18T15:00:00Z', ahora)).toBe('18 dic')
    expect(cuandoFue('2026-09-03T15:00:00Z', ahora)).toBe('3 sept')
    expect(cuandoFue('2025-12-18T15:00:00Z', ahora)).toBe('18 dic 2025')
  })

  test('un instante ilegible no inventa una fecha', () => {
    expect(cuandoFue('no-es-fecha', ahora)).toBe('')
  })
})

describe('momentoExacto', () => {
  test('el día, la fecha y la hora con segundos en Santiago', () => {
    expect(momentoExacto('2026-12-22T15:10:43Z')).toBe('martes 22 dic 2026 · 12:10:43')
  })

  test('medianoche es 00, no 24', () => {
    expect(momentoExacto('2026-12-22T03:00:05Z')).toBe('martes 22 dic 2026 · 00:00:05')
  })

  test('un instante ilegible no inventa una fecha', () => {
    expect(momentoExacto('')).toBe('')
  })
})
