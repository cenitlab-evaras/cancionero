'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashToken } from '@/lib/invitacion/token'
import { unirseConQrFlujo } from '@/lib/invitacion/unirse'

/**
 * Unirse al coro con un QR de invitación (2026-12-24; reserva y tope de
 * intentos, 2026-12-25).
 *
 * Excepción aprobada al cliente admin (CLAUDE.md): crear la cuenta sin pasar
 * por el correo, y reservar / contar fallos / soltar el QR (funciones solo de
 * `service_role`, migración 20261225020000). Lo demás (vínculo, aprobación,
 * marcar el QR usado) lo hace `aceptar_invitacion_qr` con la sesión de la
 * persona. El orden de los pasos vive en `lib/invitacion/unirse.ts`.
 */

type Fallo = { ok: false; error: string }

const Token = z.string().regex(/^[0-9a-f]{64}$/)
const Cuenta = z.object({
  email: z.string().trim().toLowerCase().email('Ese correo no parece válido.'),
  clave: z.string().min(8, 'La contraseña necesita al menos 8 caracteres.').max(72),
})

async function aceptar(
  supabase: Awaited<ReturnType<typeof createClient>>,
  hash: string
): Promise<Fallo | null> {
  // El mismo cliente que acaba de entrar: lleva la sesión en memoria.
  const { error } = await supabase.rpc('aceptar_invitacion_qr', { p_hash: hash })
  return error ? { ok: false, error: 'Este QR ya no es válido. Pide uno nuevo al director.' } : null
}

/** Cuenta nueva (o existente, con su clave) y unirse. */
export async function unirseConQr(
  token: string,
  raw: { email: string; clave: string; tieneCuenta: boolean }
): Promise<Fallo> {
  if (!Token.safeParse(token).success) return { ok: false, error: 'Este QR no es válido.' }
  const cuenta = Cuenta.safeParse(raw)
  if (!cuenta.success) return { ok: false, error: cuenta.error.issues[0]?.message ?? 'Revisa los datos.' }
  const hash = hashToken(token)

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return { ok: false, error: 'No pudimos procesar el QR ahora. Intenta en un rato.' }
  }
  const supabase = await createClient()
  let reserva: string | null = null

  const resultado = await unirseConQrFlujo(
    {
      reservar: async () => {
        const { data, error } = await admin.rpc('reservar_invitacion_qr', { p_hash: hash })
        const fila = (data as { reserva: string; nombre: string }[] | null)?.[0]
        if (error || !fila) return null
        reserva = fila.reserva
        return { nombre: fila.nombre }
      },
      crearCuenta: async (email, clave, nombre) => {
        const { error } = await admin.auth.admin.createUser({
          email,
          password: clave,
          email_confirm: true,
          user_metadata: { nombre },
        })
        if (!error) return { ok: true }
        return { ok: false, yaExiste: /already|registered|exists/i.test(error.message) }
      },
      entrar: async (email, clave) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password: clave })
        return !error
      },
      aceptar: async () => (await aceptar(supabase, hash)) === null,
      fallar: async () => {
        const { data } = await admin.rpc('fallo_invitacion_qr', { p_hash: hash, p_reserva: reserva })
        return { anulado: data === true }
      },
      liberar: async () => {
        await admin.rpc('liberar_invitacion_qr', { p_hash: hash, p_reserva: reserva })
      },
    },
    { ...cuenta.data, tieneCuenta: raw.tieneCuenta === true }
  )

  if (!resultado.ok) return resultado
  redirect('/')
}

/** Ya con sesión abierta: solo unirse. */
export async function unirseConSesion(token: string): Promise<Fallo> {
  if (!Token.safeParse(token).success) return { ok: false, error: 'Este QR no es válido.' }
  const fallo = await aceptar(await createClient(), hashToken(token))
  if (fallo) return fallo
  redirect('/')
}
