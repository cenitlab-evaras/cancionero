import { describe, expect, test, vi } from 'vitest'
import { avisarPorWhatsApp } from './avisar'
import { firmar } from './firma'

const env = { CRM_MJ_URL: 'https://crm.ejemplo.cl/', CANCIONERO_BOT_SECRETO: 'secreto' }
const responde = (status: number, cuerpo: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(cuerpo), { status })) as unknown as typeof fetch

describe('avisarPorWhatsApp', () => {
  test('envía firmado a crm-mj con el teléfono en dígitos', async () => {
    const f = responde(200, { ok: true })
    const r = await avisarPorWhatsApp('+56 9 1234-5678', 'Hola', { env, fetch: f })
    expect(r).toEqual({ ok: true })
    const [url, init] = (f as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0]
    expect(url).toBe('https://crm.ejemplo.cl/api/cancionero/avisar')
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"telefono":"56912345678","texto":"Hola"}')
    const headers = init.headers as Record<string, string>
    expect(headers['x-cancionero-firma']).toBe(firmar(init.body as string, 'secreto'))
  })

  test('sin CRM_MJ_URL o sin secreto: no llama y falla', async () => {
    const f = responde(200, { ok: true })
    expect((await avisarPorWhatsApp('569', 'x', { env: { CANCIONERO_BOT_SECRETO: 's' }, fetch: f })).ok).toBe(false)
    expect((await avisarPorWhatsApp('569', 'x', { env: { CRM_MJ_URL: 'https://a' }, fetch: f })).ok).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })

  test('500, ok:false o red caída: falla sin lanzar', async () => {
    expect((await avisarPorWhatsApp('569', 'x', { env, fetch: responde(500, {}) })).ok).toBe(false)
    expect((await avisarPorWhatsApp('569', 'x', { env, fetch: responde(200, { ok: false }) })).ok).toBe(false)
    const cae = vi.fn(async () => {
      throw new Error('red')
    }) as unknown as typeof fetch
    const r = await avisarPorWhatsApp('569', 'x', { env, fetch: cae })
    expect(r.ok).toBe(false)
  })
})
