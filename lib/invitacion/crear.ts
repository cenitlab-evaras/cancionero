import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizarEmail, vencimientoDesde } from '@/lib/motores/invitacion'
import { hashToken, tokenCrudo } from '@/lib/invitacion/token'
import type { RolLocal } from '@/lib/permisos'

/**
 * Crear una invitación y mandar el link — compartido por `invitarDirector`,
 * `invitarMiembro` y la resolución de solicitudes del bot.
 *
 * NO es 'use server': no es un endpoint, solo lo importan acciones que ya
 * validaron sesión y capacidad. La fila la escribe la sesión de quien invita
 * (la RLS decide); el cliente admin se usa solo en `enviarLink`.
 */

export type ResultadoEnvio = { ok: true } | { ok: false; error: string }

/** El link vuelve a la app con el token crudo; sin `SITE_URL` no hay link válido. */
export function enlaceDeInvitacion(token: string): string | null {
  const base = process.env.SITE_URL?.trim()
  if (!base) return null
  return `${base.replace(/\/+$/, '')}/auth/confirm?inv=${encodeURIComponent(token)}`
}

/**
 * Manda el link de invitación.
 *
 * Cuenta nueva: `inviteUserByEmail`. Cuenta existente (ese primer intento
 * falla): link mágico, que inicia sesión sin crear un segundo perfil.
 *
 * Un fallo NO borra la invitación: la fila queda pendiente para «Reenviar»,
 * que es justo lo que el diseño pide cuando el SMTP está caído.
 */
export async function enviarLink(email: string, redirectTo: string): Promise<ResultadoEnvio> {
  let admin
  try {
    admin = createAdminClient()
  } catch {
    return { ok: false, error: 'El envío de correos no está configurado en el servidor.' }
  }

  const invitacion = await admin.auth.admin.inviteUserByEmail(email, { redirectTo })
  if (!invitacion.error) return { ok: true }

  const magico = await admin.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
  })
  if (!magico.error) return { ok: true }

  return {
    ok: false,
    error:
      'No pudimos enviar el correo de invitación. La invitación quedó pendiente: reintenta con «Reenviar».',
  }
}

/** El mensaje exacto para los errores que la RLS deja llegar del insert. */
export function errorDeInsercion(error: { code?: string | null }): string {
  if (error.code === '23505') {
    return 'Ya hay una invitación pendiente para ese correo en ese coro.'
  }
  if (error.code === '23503') {
    return 'Ese coro ya no existe o no puedes invitarlo.'
  }
  return 'No pudimos crear la invitación.'
}

export type ResultadoInvitacion =
  | {
      ok: true
      invitacionId: string
      /** La fila quedó creada pero el correo no salió: sigue pendiente para «Reenviar». */
      envioError?: string
    }
  | { ok: false; error: string }

export async function crearInvitacion(
  supabase: SupabaseClient,
  entrada: { email: string; coroId: string; rolLocal: RolLocal; creadaPor: string }
): Promise<ResultadoInvitacion> {
  const email = normalizarEmail(entrada.email)
  const token = tokenCrudo()
  const redirectTo = enlaceDeInvitacion(token)
  if (!redirectTo) return { ok: false, error: 'Falta configurar SITE_URL en el servidor.' }

  const { data, error } = await supabase
    .from('invitacion')
    .insert({
      email,
      coro_id: entrada.coroId,
      rol_local: entrada.rolLocal,
      token_hash: hashToken(token),
      creada_por: entrada.creadaPor,
      expira_en: vencimientoDesde(new Date()),
    })
    .select('id')
    .single()

  if (error || !data) return { ok: false, error: errorDeInsercion(error ?? {}) }

  const envio = await enviarLink(email, redirectTo)
  return envio.ok
    ? { ok: true, invitacionId: data.id as string }
    : { ok: true, invitacionId: data.id as string, envioError: envio.error }
}
