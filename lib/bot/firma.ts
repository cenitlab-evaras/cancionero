/**
 * Firma HMAC-SHA256 de los mensajes que el servicio de WhatsApp reenvía al bot.
 *
 * Solo para el servidor (usa `node:crypto`). Sin estado: el secreto entra como
 * parámetro y nunca se guarda aquí.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

/** Firma hexadecimal del cuerpo con el secreto compartido. */
export function firmar(cuerpo: string, secreto: string): string {
  return createHmac('sha256', secreto).update(cuerpo).digest('hex')
}

/**
 * Comprueba la firma en tiempo constante. `false` si falta la firma o el
 * secreto, o si los largos no coinciden (`timingSafeEqual` lanzaría).
 */
export function firmaValida(cuerpo: string, firma: string | null, secreto: string | undefined): boolean {
  if (!firma || !secreto) return false
  const esperada = Buffer.from(firmar(cuerpo, secreto), 'hex')
  const recibida = Buffer.from(firma, 'hex')
  if (esperada.length !== recibida.length) return false
  return timingSafeEqual(esperada, recibida)
}
