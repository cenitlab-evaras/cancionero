import QRCode from 'qrcode'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { codigoValido, enlaceWhatsApp } from '@/lib/motores/bot-enlace'

/**
 * Descarga del QR de un origen — solo admin. El número del bot es de servidor
 * (`WHATSAPP_NUMERO_BOT`, nunca NEXT_PUBLIC_).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ codigo: string }> }) {
  const sesion = await obtenerSesion()
  if (!sesion) return new Response('Debes iniciar sesión.', { status: 401 })
  if (!puede(sesion.sujeto, 'resolver_solicitud')) {
    return new Response('No tienes acceso.', { status: 403 })
  }

  const codigo = (await ctx.params).codigo.trim().toUpperCase()
  if (!codigoValido(codigo)) return new Response('Código no válido.', { status: 400 })

  const numero = process.env.WHATSAPP_NUMERO_BOT
  if (!numero || numero.replace(/\D/g, '') === '') {
    return new Response('Falta configurar el número del bot.', { status: 503 })
  }

  const png = await QRCode.toBuffer(enlaceWhatsApp(numero, codigo), { width: 1024, margin: 2 })
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': `attachment; filename="qr-${codigo}.png"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
