import 'server-only'

/**
 * El único cliente de modelo del producto (PRD §16, revisado el 2026-12-24):
 * traduce el pedido de un widget de Hoy a una receta JSON. Solo servidor.
 * La API de DeepSeek es compatible con la de chat completions de OpenAI.
 *
 * No recibe datos del coro: solo las instrucciones fijas y el texto del pedido.
 */

const URL_API = 'https://api.deepseek.com/chat/completions'
const TIEMPO_LIMITE_MS = 8000

export async function pedirReceta(
  instrucciones: string,
  pedido: string
): Promise<{ ok: true; json: unknown } | { ok: false; error: string }> {
  const clave = process.env.DEEPSEEK_API_KEY
  if (!clave) return { ok: false, error: 'La IA no está configurada.' }

  const control = new AbortController()
  const reloj = setTimeout(() => control.abort(), TIEMPO_LIMITE_MS)
  try {
    const r = await fetch(URL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clave}` },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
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
    if (!r.ok) return { ok: false, error: 'No pude armarlo ahora. Intenta en un rato.' }
    const cuerpo = (await r.json()) as { choices?: { message?: { content?: string } }[] }
    const texto = cuerpo.choices?.[0]?.message?.content
    if (!texto) return { ok: false, error: 'No pude armarlo ahora. Intenta en un rato.' }
    return { ok: true, json: JSON.parse(texto) }
  } catch {
    return { ok: false, error: 'No pude armarlo ahora. Intenta en un rato.' }
  } finally {
    clearTimeout(reloj)
  }
}
