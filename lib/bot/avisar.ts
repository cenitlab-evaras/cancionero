/**
 * Le pide a crm-mj que mande un WhatsApp (2026-12-22, aviso al descartar).
 *
 * El Cancionero no tiene acceso a la API de WhatsApp: el número es el de Mod
 * Journey y lo maneja crm-mj. El cuerpo va firmado con el secreto compartido
 * del bot (`x-cancionero-firma`). Nunca lanza: el descarte no depende de esto.
 * Solo servidor.
 */
import { firmar } from './firma'

const LIMITE_MS = 5_000

export async function avisarPorWhatsApp(
  telefono: string,
  texto: string,
  deps: { env?: Record<string, string | undefined>; fetch?: typeof fetch } = {}
): Promise<{ ok: true } | { ok: false; motivo: string }> {
  const env = deps.env ?? process.env
  const pedir = deps.fetch ?? fetch
  const base = env.CRM_MJ_URL?.trim().replace(/\/+$/, '')
  const secreto = env.CANCIONERO_BOT_SECRETO?.trim()
  if (!base || !secreto) return { ok: false, motivo: 'Falta CRM_MJ_URL o CANCIONERO_BOT_SECRETO.' }

  const cuerpo = JSON.stringify({ telefono: telefono.replace(/\D/g, ''), texto })
  try {
    const r = await pedir(`${base}/api/cancionero/avisar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-cancionero-firma': firmar(cuerpo, secreto) },
      body: cuerpo,
      signal: AbortSignal.timeout(LIMITE_MS),
    })
    const datos = (await r.json().catch(() => null)) as { ok?: boolean; motivo?: string } | null
    if (!r.ok || datos?.ok !== true) {
      return { ok: false, motivo: datos?.motivo ?? `crm-mj respondió ${r.status}` }
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, motivo: e instanceof Error ? e.message : 'No se pudo llegar a crm-mj.' }
  }
}
