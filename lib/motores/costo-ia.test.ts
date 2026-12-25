import { describe, expect, test } from 'vitest'
import { costoDeLlamada, esHoraPunta, formatearUsd, tokensDeUso, TARIFA_FLASH } from './costo-ia'

// 2026-12-21 es lunes; 2026-12-26, sábado.
const lunes = (hhmm: string) => new Date(`2026-12-21T${hhmm}:00Z`)

describe('esHoraPunta — 01:00–04:00 y 06:00–10:00 UTC, de lunes a viernes', () => {
  test('dentro de las dos franjas, en día hábil', () => {
    expect(esHoraPunta(lunes('01:00'))).toBe(true)
    expect(esHoraPunta(lunes('03:59'))).toBe(true)
    expect(esHoraPunta(lunes('06:00'))).toBe(true)
    expect(esHoraPunta(lunes('09:59'))).toBe(true)
    expect(esHoraPunta(new Date('2026-12-25T08:30:00Z'))).toBe(true) // viernes
  })

  test('los bordes de salida y el hueco de 04 a 06 no son punta', () => {
    expect(esHoraPunta(lunes('00:59'))).toBe(false)
    expect(esHoraPunta(lunes('04:00'))).toBe(false)
    expect(esHoraPunta(lunes('05:30'))).toBe(false)
    expect(esHoraPunta(lunes('10:00'))).toBe(false)
    expect(esHoraPunta(lunes('15:00'))).toBe(false)
  })

  test('el fin de semana nunca es punta (cuenta el día UTC, no el de Chile)', () => {
    expect(esHoraPunta(new Date('2026-12-26T08:00:00Z'))).toBe(false) // sábado
    expect(esHoraPunta(new Date('2026-12-27T02:00:00Z'))).toBe(false) // domingo
    // Domingo 23:30 en Chile = lunes 02:30 UTC: es punta.
    expect(esHoraPunta(new Date('2026-12-28T02:30:00Z'))).toBe(true)
  })
})

describe('tokensDeUso', () => {
  test('lee las tres cifras de DeepSeek', () => {
    expect(
      tokensDeUso({ prompt_cache_hit_tokens: 900, prompt_cache_miss_tokens: 100, completion_tokens: 40 })
    ).toEqual({ cache: 900, sinCache: 100, salida: 40 })
  })

  test('sin el desglose de caché, toda la entrada se cobra como sin caché (lo más caro)', () => {
    expect(tokensDeUso({ prompt_tokens: 1000, completion_tokens: 10 })).toEqual({ cache: 0, sinCache: 1000, salida: 10 })
  })

  test('valores raros (negativos, decimales, texto) no inflan ni rompen', () => {
    expect(
      tokensDeUso({ prompt_cache_hit_tokens: -5, prompt_cache_miss_tokens: 10.7, completion_tokens: 'x' as unknown as number })
    ).toEqual({ cache: 0, sinCache: 10, salida: 0 })
    expect(tokensDeUso(undefined)).toEqual({ cache: 0, sinCache: 0, salida: 0 })
  })
})

describe('costoDeLlamada — tarifa por millón de tokens', () => {
  const uso = { prompt_cache_hit_tokens: 1_000_000, prompt_cache_miss_tokens: 1_000_000, completion_tokens: 1_000_000 }

  test('en hora punta: 0,006 + 0,30 + 1,20 por millón', () => {
    const c = costoDeLlamada(uso, lunes('07:00'))
    expect(c.horaPunta).toBe(true)
    expect(c.costoUsd).toBeCloseTo(1.506, 10)
  })

  test('fuera de la punta, la mitad', () => {
    const c = costoDeLlamada(uso, lunes('12:00'))
    expect(c.horaPunta).toBe(false)
    expect(c.costoUsd).toBeCloseTo(0.753, 10)
  })

  test('un pedido típico de widget cuesta fracciones de centavo', () => {
    const c = costoDeLlamada(
      { prompt_cache_hit_tokens: 1408, prompt_cache_miss_tokens: 92, completion_tokens: 60 },
      lunes('08:00')
    )
    // 1408·0,006 + 92·0,30 + 60·1,20 = 8,448 + 27,6 + 72 = 108,048 por millón
    expect(c.costoUsd).toBe(0.00010805) // redondeado a 8 decimales
    expect(c).toMatchObject({ cache: 1408, sinCache: 92, salida: 60 })
  })

  test('se redondea a 8 decimales (lo que guarda la base) y nunca pasa la tarifa punta', () => {
    const c = costoDeLlamada({ prompt_cache_miss_tokens: 1, completion_tokens: 1 }, lunes('12:00'))
    expect(c.costoUsd).toBe(0.00000075)
    const punta = (1 * TARIFA_FLASH.entradaSinCache + 1 * TARIFA_FLASH.salida) / 1e6
    expect(c.costoUsd).toBeLessThanOrEqual(punta)
  })

  test('sin uso, costo cero', () => {
    expect(costoDeLlamada(undefined, lunes('07:00')).costoUsd).toBe(0)
  })
})

describe('formatearUsd — 2 decimales; 4 o 5 cuando el monto es muy chico', () => {
  test('montos normales', () => {
    expect(formatearUsd(3.31)).toBe('US$ 3,31')
    expect(formatearUsd(1)).toBe('US$ 1,00')
    expect(formatearUsd(0.5)).toBe('US$ 0,50')
    expect(formatearUsd(1234.5)).toBe('US$ 1.234,50')
  })

  test('cero es cero', () => {
    expect(formatearUsd(0)).toBe('US$ 0,00')
  })

  test('montos bajo un centavo muestran cifras que se puedan leer', () => {
    expect(formatearUsd(0.0042)).toBe('US$ 0,0042')
    expect(formatearUsd(0.000108)).toBe('US$ 0,00011')
    expect(formatearUsd(0.00003)).toBe('US$ 0,00003')
  })

  test('lo que no alcanza a 0,00001 se dice así, sin mostrar 0,00', () => {
    expect(formatearUsd(0.000001)).toBe('< US$ 0,00001')
  })
})
