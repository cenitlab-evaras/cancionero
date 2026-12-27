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
  pedidoDeCancionero,
  RecetaEsquema,
  validarReceta,
  type Receta,
} from '@/lib/motores/widget-receta'
import { pintarWidget, type Pintado } from '@/lib/motores/widget-datos'
import { costoDeLlamada, type UsoDeepseek } from '@/lib/motores/costo-ia'
import { mensajeDeBloqueo, mensajeDeCupo } from '@/lib/motores/gasto-ia'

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
): Promise<{ ok: true; receta: Receta; vista: Pintado } | { ok: true; cancionero: string } | Fallo> {
  const texto = z.string().trim().min(3).max(300).safeParse(pedido)
  if (!texto.success) return { ok: false, error: 'Escribe qué quieres ver (entre 3 y 300 letras).' }

  const sesion = await obtenerSesion()
  if (!sesion?.coroActivo) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'armar_widget')) return { ok: false, error: 'No tienes permiso para armar widgets.' }

  const supabase = await createClient()
  // Gasto de IA (2026-12-25): antes de llamar, la base dice si se puede gastar
  // (IA encendida, topes del mes y del día; el admin no tiene tope). Si no, no
  // se llama a DeepSeek y el cupo de la persona no se toca.
  const { data: motivo, error: errGasto } = await supabase.rpc('ia_puede_gastar')
  if (errGasto) return { ok: false, error: 'No pude armarlo ahora. Intenta en un rato.' }
  if (typeof motivo === 'string') return { ok: false, error: mensajeDeBloqueo(motivo, hoyISO()) }

  // El cupo por persona lo cuenta un trigger en la base (lee el ajuste y deja
  // fuera al admin): acá solo se traduce el error, con el número que trae.
  const { data: pedidoFila, error: errTope } = await supabase.from('widget_pedidos').insert({}).select('id').single()
  if (errTope || !pedidoFila) {
    const cupo = /tope_diario_widgets:(\d+)/.exec(errTope?.message ?? '')
    return {
      ok: false,
      error: cupo ? mensajeDeCupo(Number(cupo[1])) : 'No pude armarlo ahora. Intenta en un rato.',
    }
  }

  const coroId = sesion.coroActivo.id
  const momentos = await momentosDelCoro(coroId).catch(() => [])
  const r = await pedirReceta(instruccionesParaModelo(momentos), texto.data)
  // Lo que DeepSeek cobró se registra aunque la respuesta no sirva.
  if (r.uso) await registrarConsumo(supabase, pedidoFila.id as number, coroId, r.modelo, r.uso)
  if (!r.ok) return { ok: false, error: r.error }
  // Cancioneros personales (2026-12-25): la IA no muestra, propone crear el
  // borrador con un título. No se crea nada acá: la persona lo confirma y
  // `crearCancionero` vuelve a validar y a pedir el permiso.
  const titulo = pedidoDeCancionero(r.json)
  if (titulo) {
    if (!puede(sesion.sujeto, 'armar_cancionero')) return { ok: false, error: 'No tienes permiso para armar cancioneros.' }
    return { ok: true, cancionero: titulo }
  }
  const v = validarReceta(r.json)
  if (!v.ok) return { ok: false, error: v.motivo }

  const datos = await fuentesParaWidgets(coroId, [v.receta], sesion.usuarioId)
  return { ok: true, receta: v.receta, vista: pintarWidget(v.receta, datos, hoyISO()) }
}

/**
 * Registra el costo de una llamada, calculado con la tarifa de ESTE instante.
 * La función de la base solo acepta un pedido propio y una vez. Si falla, el
 * widget sigue: no se le quita al usuario lo que ya se pagó; queda en el log.
 */
async function registrarConsumo(
  supabase: Awaited<ReturnType<typeof createClient>>,
  pedidoId: number,
  coroId: string,
  modelo: string,
  uso: UsoDeepseek
) {
  const c = costoDeLlamada(uso, new Date())
  const { error } = await supabase.rpc('registrar_consumo_ia', {
    p_pedido: pedidoId,
    p_coro: coroId,
    p_modelo: modelo,
    p_cache: c.cache,
    p_sin_cache: c.sinCache,
    p_salida: c.salida,
    p_costo: c.costoUsd,
  })
  if (error) console.error('[gasto-ia] no se registró el consumo:', error.message)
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
