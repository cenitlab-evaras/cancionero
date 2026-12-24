/**
 * Invitación personal por QR (2026-12-24). Puro: el «ahora» entra como parámetro.
 */

export const DIAS_VIGENCIA_QR = 7

export type EstadoQr = 'pendiente' | 'usado' | 'vencido' | 'anulado'

export type FilaQr = {
  expiraEn: string
  usadaEn: string | null
  anuladaEn: string | null
}

/** Usado gana a anulado y a vencido: es lo que pasó de verdad. */
export function estadoDeQr(q: FilaQr, ahora: Date): EstadoQr {
  if (q.usadaEn) return 'usado'
  if (q.anuladaEn) return 'anulado'
  if (new Date(q.expiraEn).getTime() <= ahora.getTime()) return 'vencido'
  return 'pendiente'
}

export function vencimientoQr(ahora: Date): string {
  return new Date(ahora.getTime() + DIAS_VIGENCIA_QR * 86_400_000).toISOString()
}

/** El nombre que escribe el director: sin espacios de más, 1–80 letras. */
export function normalizarNombreQr(nombre: string): string | null {
  const limpio = nombre.replace(/\s+/g, ' ').trim()
  return limpio.length >= 1 && limpio.length <= 80 ? limpio : null
}

/** El enlace que va dentro del QR. Sin `SITE_URL` no hay enlace válido. */
export function enlaceDeQr(base: string | undefined, token: string): string | null {
  const b = base?.trim()
  if (!b) return null
  return `${b.replace(/\/+$/, '')}/unirse?c=${encodeURIComponent(token)}`
}
