'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashToken } from '@/lib/invitacion/token'

/**
 * Unirse al coro con un QR de invitación (2026-12-24).
 *
 * Excepción aprobada al cliente admin (CLAUDE.md): crear la cuenta sin pasar
 * por el correo. Solo después de comprobar que el QR sirve, y solo para
 * `auth.admin.createUser`; todo lo demás (vínculo, aprobación, marcar el QR
 * usado) lo hace `aceptar_invitacion_qr` con la sesión de la persona.
 */

type Fallo = { ok: false; error: string }

const Token = z.string().regex(/^[0-9a-f]{64}$/)
const Cuenta = z.object({
  email: z.string().trim().toLowerCase().email('Ese correo no parece válido.'),
  clave: z.string().min(8, 'La contraseña necesita al menos 8 caracteres.').max(72),
})

async function qrSirve(hash: string) {
  const supabase = await createClient()
  const { data } = await supabase.rpc('invitacion_qr_publica', { p_hash: hash })
  return (data as { nombre: string }[] | null)?.[0] ?? null
}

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
  const { email, clave } = cuenta.data
  const hash = hashToken(token)

  const qr = await qrSirve(hash)
  if (!qr) return { ok: false, error: 'Este QR ya se usó, se anuló o venció. Pide uno nuevo al director.' }

  if (!raw.tieneCuenta) {
    let admin
    try {
      admin = createAdminClient()
    } catch {
      return { ok: false, error: 'No pudimos crear tu cuenta ahora. Intenta en un rato.' }
    }
    const { error } = await admin.auth.admin.createUser({
      email,
      password: clave,
      email_confirm: true,
      user_metadata: { nombre: qr.nombre },
    })
    if (error) {
      const yaExiste = /already|registered|exists/i.test(error.message)
      return {
        ok: false,
        error: yaExiste
          ? 'Ya hay una cuenta con ese correo. Marca «Ya tengo cuenta» y entra con tu contraseña.'
          : 'No pudimos crear tu cuenta. Revisa el correo y la contraseña.',
      }
    }
  }

  const supabase = await createClient()
  const { error: errEntrar } = await supabase.auth.signInWithPassword({ email, password: clave })
  if (errEntrar) return { ok: false, error: 'El correo o la contraseña no coinciden.' }

  const fallo = await aceptar(supabase, hash)
  if (fallo) return fallo
  redirect('/')
}

/** Ya con sesión abierta: solo unirse. */
export async function unirseConSesion(token: string): Promise<Fallo> {
  if (!Token.safeParse(token).success) return { ok: false, error: 'Este QR no es válido.' }
  const fallo = await aceptar(await createClient(), hashToken(token))
  if (fallo) return fallo
  redirect('/')
}
