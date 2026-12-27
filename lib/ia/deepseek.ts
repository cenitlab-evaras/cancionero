import 'server-only'
import type { UsoDeepseek } from '@/lib/motores/costo-ia'

/**
 * El único cliente de modelo del producto (PRD §16, revisado el 2026-12-24):
 * traduce el pedido de un widget de Hoy a una receta JSON. Solo servidor.
 * La API de DeepSeek es compatible con la de chat completions de OpenAI.
 *
 * No recibe datos del coro: solo las instrucciones fijas y el texto del pedido.
 *
 * Devuelve también el `usage` y el modelo (2026-12-25, gasto de IA): quien
 * llama registra el costo, incluso si la respuesta no se pudo leer (DeepSeek la
 * cobró igual). Si la API no respondió, no hay `usage` y no hay cobro.
 */

const URL_API = 'https://api.deepseek.com/chat/completions'
const URL_SALDO = 'https://api.deepseek.com/user/balance'
const TIEMPO_LIMITE_MS = 8000

export type RespuestaIA =
  | { ok: true; json: unknown; uso: UsoDeepseek | null; modelo: string }
  | { ok: false; error: string; uso: UsoDeepseek | null; modelo: string }

const NO_PUDE = 'No pude armarlo ahora. Intenta en un rato.'

/**
 * Solo en desarrollo: `DEEPSEEK_SIMULAR=1` responde una receta fija con un
 * `usage` inventado, para probar el registro del gasto sin pagarle a DeepSeek.
 * En producción no existe.
 *
 * Cancioneros (2026-12-25): si el pedido habla de un cancionero, simula
 * `{"cancionero": …}`; si dice «imposible», un `error` largo (para ver que el
 * mensaje no sale cortado a media palabra).
 */
function simulada(modelo: string, pedido = ''): RespuestaIA | null {
  if (process.env.NODE_ENV === 'production' || process.env.DEEPSEEK_SIMULAR !== '1') return null
  const cancionero = /cancionero\s+(?:para\s+)?(.+)/i.exec(pedido)
  const json = /imposible/i.test(pedido)
    ? {
        error:
          'No puedo hacer eso con lo que la app tiene: los widgets muestran cantos, celebraciones, favoritas, lecturas o inscripciones, y tu pedido no calza con ninguna de esas fuentes ni con sus formas, así que prueba pidiéndolo de otra manera, por ejemplo con los cantos más cantados.',
      }
    : cancionero
      ? { cancionero: cancionero[1].replace(/^(la|el)\s+/i, '').replace(/^\w/, (l) => l.toUpperCase()) }
      : { nombre: 'Tus favoritas (simulado)', fuente: 'favoritas', filtro: {}, forma: 'lista' }
  return {
    ok: true,
    json,
    uso: { prompt_cache_hit_tokens: 1280, prompt_cache_miss_tokens: 160, completion_tokens: 60 },
    modelo: `${modelo} (simulado)`,
  }
}

export async function pedirReceta(instrucciones: string, pedido: string): Promise<RespuestaIA> {
  const modelo = process.env.DEEPSEEK_MODEL || 'deepseek-chat'
  const simulacion = simulada(modelo, pedido)
  if (simulacion) return simulacion

  const clave = process.env.DEEPSEEK_API_KEY
  if (!clave) return { ok: false, error: 'La IA no está configurada.', uso: null, modelo }

  const control = new AbortController()
  const reloj = setTimeout(() => control.abort(), TIEMPO_LIMITE_MS)
  try {
    const r = await fetch(URL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clave}` },
      body: JSON.stringify({
        model: modelo,
        messages: [
          { role: 'system', content: instrucciones },
          { role: 'user', content: pedido },
        ],
        response_format: { type: 'json_object' },
        temperature: 0,
        max_tokens: 300,
      }),
      signal: control.signal,
    })
    if (!r.ok) return { ok: false, error: NO_PUDE, uso: null, modelo }
    const cuerpo = (await r.json()) as {
      model?: string
      usage?: UsoDeepseek
      choices?: { message?: { content?: string } }[]
    }
    const uso = cuerpo.usage ?? null
    const modeloReal = typeof cuerpo.model === 'string' && cuerpo.model ? cuerpo.model : modelo
    const texto = cuerpo.choices?.[0]?.message?.content
    if (!texto) return { ok: false, error: NO_PUDE, uso, modelo: modeloReal }
    try {
      return { ok: true, json: JSON.parse(texto), uso, modelo: modeloReal }
    } catch {
      return { ok: false, error: NO_PUDE, uso, modelo: modeloReal }
    }
  } catch {
    return { ok: false, error: NO_PUDE, uso: null, modelo }
  } finally {
    clearTimeout(reloj)
  }
}

/**
 * El saldo cargado en DeepSeek, en US$ (lo lee el panel del admin). La consulta
 * es gratis. Sin clave, o si la API falla, null: el panel dice «No pude leer el
 * saldo». Si la cuenta tiene saldo en otra moneda, también null.
 */
export async function leerSaldo(): Promise<number | null> {
  const clave = process.env.DEEPSEEK_API_KEY
  if (!clave) return null
  const control = new AbortController()
  const reloj = setTimeout(() => control.abort(), 5000)
  try {
    const r = await fetch(URL_SALDO, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${clave}` },
      signal: control.signal,
      cache: 'no-store',
    })
    if (!r.ok) return null
    const cuerpo = (await r.json()) as { balance_infos?: { currency?: string; total_balance?: string }[] }
    const usd = cuerpo.balance_infos?.find((b) => b.currency === 'USD')
    const n = usd ? Number(usd.total_balance) : NaN
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  } finally {
    clearTimeout(reloj)
  }
}
