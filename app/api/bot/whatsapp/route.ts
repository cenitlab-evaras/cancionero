/**
 * POST /api/bot/whatsapp — el servicio de WhatsApp (crm-mj) reenvía aquí los
 * mensajes del QR del Cancionero (spec 2026-12-20-qr-bot-solicitudes §2–§3).
 *
 * Cuerpo crudo → firma HMAC (401) → zod (400) → `procesarMensaje`. El cliente
 * ADMIN se crea solo DESPUÉS de validar la firma: es la segunda excepción
 * aprobada a la clave secreta (spec §4). El Cancionero no envía WhatsApp: solo
 * devuelve qué responder y crm-mj lo manda.
 */
import { firmaValida } from '@/lib/bot/firma'
import { EntradaBot, procesarMensaje } from '@/lib/bot/procesar'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

/** Firma hexadecimal exacta: `firmaValida` toleraría basura al final. */
const FIRMA = /^[0-9a-f]{64}$/i
/** Un mensaje de WhatsApp nunca se acerca a esto. */
const MAX_BYTES = 64 * 1024
const SITE_URL_POR_DEFECTO = 'https://cantoral.cenitlab.cl'

function error(estado: number, mensaje: string): Response {
  return Response.json({ error: mensaje }, { status: estado })
}

export async function POST(request: Request): Promise<Response> {
  const largo = Number(request.headers.get('content-length') ?? 0)
  if (largo > MAX_BYTES) return error(413, 'Cuerpo demasiado grande')

  const cuerpo = await request.text()
  if (cuerpo.length > MAX_BYTES) return error(413, 'Cuerpo demasiado grande')

  const firma = request.headers.get('x-cancionero-firma')
  if (!firma || !FIRMA.test(firma) || !firmaValida(cuerpo, firma, process.env.CANCIONERO_BOT_SECRETO)) {
    return error(401, 'Firma inválida')
  }

  let json: unknown
  try {
    json = JSON.parse(cuerpo)
  } catch {
    return error(400, 'JSON inválido')
  }
  const entrada = EntradaBot.safeParse(json)
  if (!entrada.success) return error(400, 'Mensaje inválido')

  try {
    const salida = await procesarMensaje(createAdminClient(), entrada.data, {
      ahora: new Date(),
      nombreDueno: process.env.CANCIONERO_NOMBRE_DUENO?.trim() || 'Eduardo',
      siteUrl: process.env.SITE_URL?.trim() || SITE_URL_POR_DEFECTO,
    })
    return Response.json(salida)
  } catch (e) {
    console.error('[bot/whatsapp]', e instanceof Error ? e.message : e)
    return error(500, 'No se pudo procesar el mensaje')
  }
}
