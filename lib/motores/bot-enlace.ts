/**
 * Motor puro del enlace de WhatsApp del QR (spec 2026-12-20-qr-bot-solicitudes).
 *
 * Sin base, sin red, sin reloj. Valida el código de origen del QR, lo extrae
 * de un mensaje reenviado y arma el enlace `wa.me` que lo lleva al bot.
 */

/** Código de origen del QR: `SANJOSE`, `JORNADA-ENE`. */
const CODIGO = /^[A-Z0-9-]{2,30}$/

/** Primer `CANCIONERO-<código>` del texto, sin distinguir mayúsculas. */
const MARCA_ORIGEN = /CANCIONERO-([A-Za-z0-9-]+)/i

export function codigoValido(codigo: string): boolean {
  return CODIGO.test(codigo)
}

/** Código de origen en mayúsculas, o `null` si el texto no trae uno válido. */
export function extraerOrigen(texto: string): string | null {
  const coincidencia = MARCA_ORIGEN.exec(texto)
  if (!coincidencia) return null
  const origen = coincidencia[1].toUpperCase()
  return codigoValido(origen) ? origen : null
}

/** Enlace `wa.me` con el número (solo dígitos) y el mensaje que trae el código. */
export function enlaceWhatsApp(numero: string, origen: string): string {
  const digitos = numero.replace(/\D/g, '')
  const texto = `Hola, quiero conocer el Cancionero 🎶 (código CANCIONERO-${origen})`
  return `https://wa.me/${digitos}?text=${encodeURIComponent(texto)}`
}
