import { GUION } from '../bot/guion'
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

const PREFIJO_REVISAR = 'revisar:'

/**
 * Una respuesta del bot, lista para mostrarla al admin (§5).
 *
 * Las opciones se guardan como slug (`10-20`) y se muestran con su etiqueta del
 * guion. Tras tres respuestas inválidas el bot guarda `revisar:<crudo>`: acá se
 * devuelve el texto crudo con `revisar: true` para que la pantalla lo marque.
 * Un valor que ya no está en el guion sale tal cual, sin inventar una etiqueta.
 */
export function leerRespuesta(
  campo: keyof typeof GUION.opciones,
  valor: string | null
): { texto: string; revisar: boolean } | null {
  if (!valor) return null
  if (valor.startsWith(PREFIJO_REVISAR)) {
    const crudo = valor.slice(PREFIJO_REVISAR.length).trim()
    return crudo ? { texto: crudo, revisar: true } : null
  }
  const opcion = (GUION.opciones[campo] as readonly { valor: string; etiqueta: string }[]).find(
    (o) => o.valor === valor
  )
  return { texto: opcion?.etiqueta ?? valor, revisar: false }
}
