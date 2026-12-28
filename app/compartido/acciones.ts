'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'

/**
 * Abrir y apagar el enlace público de un canto o una misa (2026-12-27).
 *
 * Solo el director (`editar_canto` / `editar_misa`, las mismas capacidades que
 * ya le permiten tocar el canto y la misa). La RLS de `enlaces_publicos` lo
 * vuelve a exigir y además comprueba que el coro sea el del canto o la misa.
 */

const Pedido = z.object({ tipo: z.enum(['canto', 'misa']), id: z.string().uuid() })

type ConToken = { ok: true; token: string } | { ok: false; error: string }
type Resultado = { ok: true } | { ok: false; error: string }

const SIN_PERMISO = 'Solo el director puede compartir con un enlace público.'

async function exigir(raw: unknown) {
  const datos = Pedido.safeParse(raw)
  if (!datos.success) return { ok: false as const, error: 'Revisa los datos.' }
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false as const, error: 'Tu sesión expiró. Vuelve a entrar.' }
  const capacidad = datos.data.tipo === 'canto' ? 'editar_canto' : 'editar_misa'
  if (!puede(sesion.sujeto, capacidad)) return { ok: false as const, error: SIN_PERMISO }
  return { ok: true as const, ...datos.data }
}

function revalidar(tipo: 'canto' | 'misa', id: string) {
  revalidatePath(tipo === 'canto' ? `/repertorio/${id}` : `/misas/${id}`)
}

export async function abrirEnlacePublico(raw: unknown): Promise<ConToken> {
  const ctx = await exigir(raw)
  if (!ctx.ok) return ctx
  const supabase = await createClient()
  const columna = ctx.tipo === 'canto' ? 'canto_id' : 'misa_id'

  // Si ya hay uno, es el mismo: compartir dos veces no crea dos enlaces.
  const { data: vivo } = await supabase.from('enlaces_publicos').select('token').eq(columna, ctx.id).maybeSingle()
  if (vivo?.token) return { ok: true, token: vivo.token as string }

  // El coro sale de la fila (la lee la RLS con la sesión de quien pide).
  const { data: fila } = await supabase
    .from(ctx.tipo === 'canto' ? 'cantos' : 'misas')
    .select('coro_id')
    .eq('id', ctx.id)
    .maybeSingle()
  if (!fila) return { ok: false, error: 'No encontramos eso en tu coro.' }

  // Siempre aleatorio y del servidor (repo público): nunca un id ni datos personales.
  const token = randomBytes(16).toString('base64url')
  const { error } = await supabase
    .from('enlaces_publicos')
    .insert({ coro_id: fila.coro_id, [columna]: ctx.id, token })
  if (error) return { ok: false, error: SIN_PERMISO }
  revalidar(ctx.tipo, ctx.id)
  return { ok: true, token }
}

export async function apagarEnlacePublico(raw: unknown): Promise<Resultado> {
  const ctx = await exigir(raw)
  if (!ctx.ok) return ctx
  const supabase = await createClient()
  const { error } = await supabase
    .from('enlaces_publicos')
    .delete()
    .eq(ctx.tipo === 'canto' ? 'canto_id' : 'misa_id', ctx.id)
  if (error) return { ok: false, error: 'No pudimos apagar el enlace.' }
  revalidar(ctx.tipo, ctx.id)
  return { ok: true }
}
