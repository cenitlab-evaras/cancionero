'use server'

import { revalidatePath } from 'next/cache'
import QRCode from 'qrcode'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { hashToken, tokenCrudo } from '@/lib/invitacion/token'
import { enlaceDeQr, normalizarNombreQr, vencimientoQr } from '@/lib/motores/invitacion-qr'

/**
 * QR de invitación personal (2026-12-24). El token existe solo en la respuesta
 * de `crearQr`: la base guarda el hash. Si el director pierde la imagen, anula
 * y crea otro.
 */
type Fallo = { ok: false; error: string }

export async function crearQr(
  nombre: string
): Promise<{ ok: true; enlace: string; imagen: string; nombre: string } | Fallo> {
  const limpio = normalizarNombreQr(typeof nombre === 'string' ? nombre : '')
  if (!limpio) return { ok: false, error: 'Escribe el nombre de la persona (hasta 80 letras).' }

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  const coro = sesion.coroActivo
  if (!coro || coro.rolLocal !== 'director' || !puede(sesion.sujeto, 'invitar_miembro')) {
    return { ok: false, error: 'Solo el director de este coro puede invitar miembros.' }
  }

  const token = tokenCrudo()
  const enlace = enlaceDeQr(process.env.SITE_URL, token)
  if (!enlace) return { ok: false, error: 'Falta configurar SITE_URL en el servidor.' }

  const supabase = await createClient()
  const { error } = await supabase.from('invitacion_qr').insert({
    coro_id: coro.id,
    nombre: limpio,
    token_hash: hashToken(token),
    creada_por: sesion.usuarioId,
    expira_en: vencimientoQr(new Date()),
  })
  if (error) return { ok: false, error: 'No pudimos crear el QR.' }

  const imagen = await QRCode.toDataURL(enlace, { width: 720, margin: 2 })
  revalidatePath('/coro/miembros')
  return { ok: true, enlace, imagen, nombre: limpio }
}

export async function anularQr(id: string): Promise<{ ok: true } | Fallo> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'QR inválido.' }
  const sesion = await obtenerSesion()
  if (!sesion || !puede(sesion.sujeto, 'invitar_miembro')) {
    return { ok: false, error: 'No tienes permiso para anular invitaciones.' }
  }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('invitacion_qr')
    .update({ anulada_en: new Date().toISOString() })
    .eq('id', id)
    .is('usada_en', null)
    .select('id')
  if (error || !data?.length) return { ok: false, error: 'No se pudo anular.' }
  revalidatePath('/coro/miembros')
  return { ok: true }
}
