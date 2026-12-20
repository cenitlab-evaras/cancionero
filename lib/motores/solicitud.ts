import { normalizarEmail } from './invitacion'

/**
 * Sumar a alguien de una solicitud a un coro — docs/superpowers/specs/
 * 2026-12-20-qr-bot-solicitudes-design.md §5.
 *
 * Función PURA: sin datos ni red. Si el correo ya tiene acceso al coro elegido
 * no se crea nada. Se compara normalizado, igual que se guarda.
 */
export function decidirSumar(entrada: {
  email: string
  miembrosDelCoro: string[]
}): { ok: true } | { ok: false; error: 'Ya es miembro de ese coro' } {
  const buscado = normalizarEmail(entrada.email)
  const yaEsta = entrada.miembrosDelCoro.some((m) => normalizarEmail(m) === buscado)
  return yaEsta ? { ok: false, error: 'Ya es miembro de ese coro' } : { ok: true }
}
