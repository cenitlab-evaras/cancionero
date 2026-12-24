'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { pedirReceta } from '@/lib/ia/deepseek'
import { fuentesParaWidgets, momentosDelCoro } from '@/lib/datos/widgets'
import { hoyISO } from '@/lib/datos/historial'
import {
  instruccionesParaModelo,
  RecetaEsquema,
  validarReceta,
  type Receta,
} from '@/lib/motores/widget-receta'
import { pintarWidget, type Pintado } from '@/lib/motores/widget-datos'

/**
 * Widgets de Hoy (2026-12-24). Diseño:
 * docs/superpowers/specs/2026-12-24-widgets-hoy-ia-design.md
 *
 * `armarWidget` llama a la IA y devuelve la receta con su vista previa SIN
 * guardarla. `guardarWidget` vuelve a validar antes de escribir; la RLS decide.
 */

type Fallo = { ok: false; error: string }

export async function armarWidget(
  pedido: string
): Promise<{ ok: true; receta: Receta; vista: Pintado } | Fallo> {
  const texto = z.string().trim().min(3).max(300).safeParse(pedido)
  if (!texto.success) return { ok: false, error: 'Escribe qué quieres ver (entre 3 y 300 letras).' }

  const sesion = await obtenerSesion()
  if (!sesion?.coroActivo) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'armar_widget')) return { ok: false, error: 'No tienes permiso para armar widgets.' }

  const supabase = await createClient()
  // El tope lo cuenta un trigger en la base: acá solo se traduce el error.
  const { error: errTope } = await supabase.from('widget_pedidos').insert({})
  if (errTope) {
    return {
      ok: false,
      error: errTope.message.includes('tope_diario')
        ? 'Ya armaste 10 widgets hoy. Mañana puedes seguir.'
        : 'No pude armarlo ahora. Intenta en un rato.',
    }
  }

  const coroId = sesion.coroActivo.id
  const momentos = await momentosDelCoro(coroId).catch(() => [])
  const r = await pedirReceta(instruccionesParaModelo(momentos), texto.data)
  if (!r.ok) return r
  const v = validarReceta(r.json)
  if (!v.ok) return { ok: false, error: v.motivo }

  const datos = await fuentesParaWidgets(coroId, [v.receta], sesion.usuarioId)
  return { ok: true, receta: v.receta, vista: pintarWidget(v.receta, datos, hoyISO()) }
}

export async function guardarWidget(crudo: unknown, pedido: string): Promise<{ ok: true } | Fallo> {
  const receta = RecetaEsquema.safeParse(crudo)
  if (!receta.success) return { ok: false, error: 'Esa receta no es válida.' }
  const sesion = await obtenerSesion()
  if (!sesion?.coroActivo) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'armar_widget')) return { ok: false, error: 'No tienes permiso para armar widgets.' }

  const supabase = await createClient()
  const { error } = await supabase.from('widgets').insert({
    coro_id: sesion.coroActivo.id,
    receta: receta.data,
    pedido: pedido.slice(0, 300),
  })
  if (error) return { ok: false, error: 'No se pudo guardar el widget.' }
  revalidatePath('/')
  return { ok: true }
}

const Id = z.string().uuid()

export async function compartirWidget(id: string, compartido: boolean): Promise<{ ok: true } | Fallo> {
  if (!Id.safeParse(id).success) return { ok: false, error: 'Widget inválido.' }
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'compartir_widget')) return { ok: false, error: 'Solo el director comparte widgets con el coro.' }
  const supabase = await createClient()
  const { data, error } = await supabase.from('widgets').update({ compartido }).eq('id', id).select('id')
  if (error || !data?.length) return { ok: false, error: 'No se pudo cambiar.' }
  revalidatePath('/')
  return { ok: true }
}

export async function quitarWidget(id: string): Promise<{ ok: true } | Fallo> {
  if (!Id.safeParse(id).success) return { ok: false, error: 'Widget inválido.' }
  const supabase = await createClient()
  const { data, error } = await supabase.from('widgets').delete().eq('id', id).select('id')
  if (error || !data?.length) return { ok: false, error: 'No se pudo quitar.' }
  revalidatePath('/')
  return { ok: true }
}
