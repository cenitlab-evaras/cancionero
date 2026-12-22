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

/** Tras un descarte, cuánto tiempo el bot contesta con un cierre en vez de volver a preguntar. */
export const CIERRE_TRAS_DESCARTE_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Qué hace el bot con un mensaje cuando el teléfono no tiene conversación en
 * curso, según la solicitud de su última conversación terminada:
 * - `ya-tenemos`: la solicitud sigue viva (pendiente o aprobada).
 * - `tras-descarte`: la descartaron hace menos de 7 días; un «Gracias» recibe
 *   un cierre y no vuelve a abrir el guion. Volver a escanear el QR
 *   (`traeCodigo`) sí empieza de nuevo, como dice el aviso.
 * - `empezar`: no hay solicitud, o el plazo pasó.
 */
export function sinConversacion(
  solicitud: { estado: string; resueltaEn: string | null } | null,
  traeCodigo: boolean,
  ahora: Date
): 'ya-tenemos' | 'tras-descarte' | 'empezar' {
  if (!solicitud) return 'empezar'
  if (solicitud.estado !== 'descartada') return 'ya-tenemos'
  if (traeCodigo) return 'empezar'
  const resuelta = solicitud.resueltaEn ? Date.parse(solicitud.resueltaEn) : NaN
  if (Number.isNaN(resuelta)) return 'empezar'
  return ahora.getTime() - resuelta < CIERRE_TRAS_DESCARTE_MS ? 'tras-descarte' : 'empezar'
}

/** Abre el WhatsApp de quien toca, hacia ese teléfono, con el texto listo. */
export function enlaceWhatsApp(telefono: string, texto: string): string {
  return `https://wa.me/${telefono.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`
}
