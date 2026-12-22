/**
 * El aviso por WhatsApp al descartar una solicitud (2026-12-22, diseño
 * `docs/superpowers/specs/2026-12-22-aviso-al-descartar-design.md`).
 *
 * WhatsApp deja escribir texto libre solo dentro de las 24 h desde el último
 * mensaje de la persona; después hace falta una plantilla aprobada, que no
 * hay. Pasado el plazo, el admin le escribe desde su propio WhatsApp con el
 * mismo texto (`enlaceWhatsApp`). Motor puro: el «ahora» entra como parámetro.
 */

export const VENTANA_WHATSAPP_MS = 24 * 60 * 60 * 1000

/** Si todavía se le puede escribir y hasta cuándo. Sin fecha válida, cerrada. */
export function ventanaWhatsApp(
  ultimoMensaje: string | null,
  ahora: Date
): { abierta: boolean; hasta: Date | null } {
  const desde = ultimoMensaje ? Date.parse(ultimoMensaje) : NaN
  if (Number.isNaN(desde)) return { abierta: false, hasta: null }
  const hasta = new Date(desde + VENTANA_WHATSAPP_MS)
  return { abierta: ahora.getTime() < hasta.getTime(), hasta }
}

/**
 * El texto aprobado por el dueño. No invita a responder: la respuesta caería
 * en el bot (o en el de Mod Journey); volver a escanear el QR empieza de nuevo.
 */
export function textoAvisoDescarte(nombre: string | null): string {
  const n = nombre?.trim()
  return `Hola${n ? ` ${n}` : ''}, gracias por escribirnos 🙏 Por ahora no podemos sumarte al Cancionero. Si más adelante quieres intentarlo, escanea el código QR de nuevo.`
}

/** Abre el WhatsApp de quien toca, hacia ese teléfono, con el texto listo. */
export function enlaceWhatsApp(telefono: string, texto: string): string {
  return `https://wa.me/${telefono.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`
}
