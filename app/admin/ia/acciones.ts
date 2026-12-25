'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'

/**
 * Guardar el interruptor y los topes de la IA (2026-12-25). Solo el admin:
 * `administrar_ia` para el mensaje, la RLS de `ia_ajustes` para la seguridad.
 * Diseño: docs/superpowers/specs/2026-12-25-gasto-ia-design.md
 */

/** «1,50», «1.5» o «» (vacío = sin tope, en los opcionales). */
const monto = z
  .string()
  .trim()
  .transform((s) => s.replace(/\s|US\$|\$/g, '').replace(',', '.'))
  .pipe(z.string().regex(/^\d{1,4}(\.\d{1,4})?$/, 'Escribe un monto en dólares, como 1,50.'))
  .transform(Number)
  .pipe(z.number().min(0).max(1000, 'El tope no puede pasar de US$ 1.000.'))

const montoOpcional = z
  .string()
  .trim()
  .transform((s, ctx) => {
    if (s === '') return null
    const r = monto.safeParse(s)
    if (!r.success) {
      ctx.addIssue({ code: 'custom', message: r.error.issues[0]?.message ?? 'Monto inválido.' })
      return z.NEVER
    }
    return r.data
  })

const AjustesEsquema = z.object({
  iaActiva: z.boolean(),
  topeSemanal: monto,
  topeMensual: montoOpcional,
  topeDiario: montoOpcional,
  consultasPorPersona: z.coerce
    .number({ message: 'Escribe cuántas consultas por persona.' })
    .int('Las consultas van en números enteros.')
    .min(0, 'Las consultas no pueden ser negativas.')
    .max(500, 'Como mucho 500 consultas por persona al día.'),
  avisoPorcentaje: z.coerce
    .number({ message: 'Escribe el porcentaje del aviso.' })
    .int('El aviso va en un porcentaje entero.')
    .min(1, 'El aviso va entre 1 y 100 %.')
    .max(100, 'El aviso va entre 1 y 100 %.'),
})

export type EntradaAjustes = z.input<typeof AjustesEsquema>

export async function guardarAjustesIA(entrada: EntradaAjustes): Promise<{ ok: true } | { ok: false; error: string }> {
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }
  if (!puede(sesion.sujeto, 'administrar_ia')) return { ok: false, error: 'Solo un administrador cambia los topes de la IA.' }

  const v = AjustesEsquema.safeParse(entrada)
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message ?? 'Revisa los ajustes.' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('ia_ajustes')
    .update({
      ia_activa: v.data.iaActiva,
      tope_semanal_usd: v.data.topeSemanal,
      tope_mensual_usd: v.data.topeMensual,
      tope_diario_usd: v.data.topeDiario,
      consultas_por_persona_dia: v.data.consultasPorPersona,
      aviso_porcentaje: v.data.avisoPorcentaje,
    })
    .eq('id', true)
    .select('id')
  if (error || !data?.length) return { ok: false, error: 'No se pudieron guardar los ajustes.' }

  revalidatePath('/admin/ia')
  revalidatePath('/')
  return { ok: true }
}
