/**
 * Cuánto cuesta una llamada a DeepSeek — docs/superpowers/specs/2026-12-25-gasto-ia-design.md
 *
 * Motor puro: sin red ni reloj. El instante de la llamada entra por parámetro,
 * porque la tarifa depende de la hora (punta o no). El resultado es el cobro de
 * ESE instante y se guarda tal cual en `ia_consumo`: si DeepSeek cambia la
 * tarifa, los pedidos viejos conservan lo que se pagó.
 */

/**
 * Tarifa de `deepseek-flash` (lo que hoy atiende `deepseek-chat`) en hora punta,
 * en US$ por millón de tokens. Fuera de la punta se cobra la mitad.
 */
export const TARIFA_FLASH = {
  entradaCache: 0.006,
  entradaSinCache: 0.3,
  salida: 1.2,
} as const

export type Tarifa = { entradaCache: number; entradaSinCache: number; salida: number }

/** El `usage` que devuelve la API de DeepSeek (compatible con OpenAI). */
export type UsoDeepseek = {
  prompt_tokens?: number
  prompt_cache_hit_tokens?: number
  prompt_cache_miss_tokens?: number
  completion_tokens?: number
}

export type Tokens = { cache: number; sinCache: number; salida: number }

/**
 * Hora punta: 01:00–04:00 y 06:00–10:00 UTC, de lunes a viernes (día UTC).
 * Los bordes de salida (04:00, 10:00) ya no son punta.
 */
export function esHoraPunta(instante: Date): boolean {
  const dia = instante.getUTCDay()
  if (dia === 0 || dia === 6) return false
  const minutos = instante.getUTCHours() * 60 + instante.getUTCMinutes()
  return (minutos >= 60 && minutos < 240) || (minutos >= 360 && minutos < 600)
}

function entero(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/**
 * Los tokens de una respuesta. Si falta el desglose de caché, toda la entrada se
 * cuenta como sin caché: ante la duda, el gasto se registra por lo alto.
 */
export function tokensDeUso(uso: UsoDeepseek | null | undefined): Tokens {
  if (!uso) return { cache: 0, sinCache: 0, salida: 0 }
  const tieneDesglose = uso.prompt_cache_hit_tokens !== undefined || uso.prompt_cache_miss_tokens !== undefined
  return {
    cache: tieneDesglose ? entero(uso.prompt_cache_hit_tokens) : 0,
    sinCache: tieneDesglose ? entero(uso.prompt_cache_miss_tokens) : entero(uso.prompt_tokens),
    salida: entero(uso.completion_tokens),
  }
}

/** Redondeo a 8 decimales: la precisión de `ia_consumo.costo_usd`. */
function a8(n: number): number {
  return Math.round(n * 1e8) / 1e8
}

export function costoDeLlamada(
  uso: UsoDeepseek | null | undefined,
  instante: Date,
  tarifa: Tarifa = TARIFA_FLASH
): Tokens & { costoUsd: number; horaPunta: boolean } {
  const t = tokensDeUso(uso)
  const horaPunta = esHoraPunta(instante)
  const factor = horaPunta ? 1 : 0.5
  const bruto =
    ((t.cache * tarifa.entradaCache + t.sinCache * tarifa.entradaSinCache + t.salida * tarifa.salida) / 1e6) * factor
  return { ...t, costoUsd: a8(bruto), horaPunta }
}

function numero(n: number, decimales: number): string {
  return new Intl.NumberFormat('es-CL', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(n)
}

/**
 * «US$ 3,31». Bajo un centavo se muestran 4 cifras (0,0042) y bajo una décima
 * de centavo, 5 (0,00011): un pedido cuesta fracciones de centavo y «0,00» no
 * le dice nada al admin. Lo que no alcanza a 0,00001 se dice así.
 */
export function formatearUsd(n: number): string {
  const v = Number.isFinite(n) ? n : 0
  if (v === 0) return 'US$ 0,00'
  const abs = Math.abs(v)
  if (abs >= 0.01) return `US$ ${numero(v, 2)}`
  if (abs >= 0.001) return `US$ ${numero(v, 4)}`
  if (abs >= 0.000005) return `US$ ${numero(v, 5)}`
  return '< US$ 0,00001'
}
