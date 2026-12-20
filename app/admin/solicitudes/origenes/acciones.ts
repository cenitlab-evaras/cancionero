'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { codigoValido } from '@/lib/motores/bot-enlace'

/**
 * Orígenes del QR — spec 2026-12-20-qr-bot-solicitudes.
 *
 * obtenerSesion → puede('resolver_solicitud') → zod → escribir con la sesión
 * del admin (la RLS de `origen_qr` vuelve a decidir).
 */

type Resultado = { ok: true } | { ok: false; error: string }

const Crear = z.object({
  // Mayúsculas y sin espacios en los bordes ANTES de validar: el admin escribe «sanjose».
  codigo: z
    .string()
    .transform((c) => c.trim().toUpperCase())
    .refine(codigoValido, 'El código lleva de 2 a 30 letras, números o guiones (sin espacios ni tildes).'),
  nombre: z.string().trim().min(1, 'Ponle un nombre al origen.').max(80, 'El nombre es muy largo.'),
})

const Alternar = z.object({
  id: z.string().uuid('Ese origen no es válido.'),
  activo: z.boolean(),
})

async function exigirAdmin() {
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false as const, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'resolver_solicitud')) {
    return { ok: false as const, error: 'Los orígenes del QR los administra un administrador.' }
  }
  return { ok: true as const, sesion }
}

export async function crearOrigen(raw: unknown): Promise<Resultado> {
  const datos = Crear.safeParse(raw)
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa los datos.' }
  }
  const quien = await exigirAdmin()
  if (!quien.ok) return quien

  const supabase = await createClient()
  const { error } = await supabase.from('origen_qr').insert({
    codigo: datos.data.codigo,
    nombre: datos.data.nombre,
    creado_por: quien.sesion.usuarioId,
  })
  if (error) {
    if (error.code === '23505') return { ok: false, error: 'Ya existe un origen con ese código' }
    return { ok: false, error: 'No pudimos crear el origen.' }
  }
  revalidatePath('/admin/solicitudes/origenes')
  return { ok: true }
}

export async function alternarOrigen(raw: unknown): Promise<Resultado> {
  const datos = Alternar.safeParse(raw)
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa los datos.' }
  }
  const quien = await exigirAdmin()
  if (!quien.ok) return quien

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('origen_qr')
    .update({ activo: datos.data.activo })
    .eq('id', datos.data.id)
    .select('id')
  if (error) return { ok: false, error: 'No pudimos cambiar el origen.' }
  if (!data || data.length === 0) return { ok: false, error: 'Ese origen ya no existe.' }
  revalidatePath('/admin/solicitudes/origenes')
  return { ok: true }
}
