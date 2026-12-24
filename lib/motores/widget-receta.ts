import { z } from 'zod'

/**
 * La receta de un widget de Hoy (2026-12-24).
 * Diseño: docs/superpowers/specs/2026-12-24-widgets-hoy-ia-design.md
 *
 * La IA solo propone una receta; este esquema decide si sirve. Una receta que
 * no calza no se guarda. Puro: sin red, sin Supabase, sin reloj.
 */

export const FUENTES = ['cantos', 'misas', 'favoritas', 'lecturas'] as const
export const FORMAS = ['lista', 'ranking', 'agenda', 'numero', 'lecturas'] as const
export type Fuente = (typeof FUENTES)[number]
export type Forma = (typeof FORMAS)[number]

/** Qué formas tienen sentido para cada fuente. */
export const FORMAS_DE: Record<Fuente, readonly Forma[]> = {
  cantos: ['ranking', 'lista', 'numero'],
  misas: ['agenda', 'lista', 'numero'],
  favoritas: ['lista', 'numero'],
  /** Las lecturas del día (Eucaristía Diaria): una sola forma. */
  lecturas: ['lecturas'],
}

export const RecetaEsquema = z
  .object({
    nombre: z.string().trim().min(1).max(60),
    fuente: z.enum(FUENTES),
    filtro: z
      .object({
        /** cantos: código de momento (entrada, comunion…). */
        momento: z.string().trim().min(1).max(40).optional(),
        /** cantos: solo los que nunca se cantaron, o los que hace mucho. */
        orden: z.enum(['mas_cantados', 'menos_cantados', 'olvidados']).optional(),
        /** misas: próximas o ya celebradas. */
        cuando: z.enum(['proximas', 'pasadas']).optional(),
        tope: z.number().int().min(1).max(10).optional(),
      })
      .strict()
      .default({}),
    forma: z.enum(FORMAS),
  })
  .strict()
  .superRefine((r, ctx) => {
    if (!FORMAS_DE[r.fuente].includes(r.forma)) {
      ctx.addIssue({ code: 'custom', message: `La forma «${r.forma}» no sirve para ${r.fuente}.` })
    }
    const f = r.filtro
    if (r.fuente !== 'cantos' && (f.momento || f.orden)) {
      ctx.addIssue({ code: 'custom', message: 'Ese filtro solo aplica a cantos.' })
    }
    if (r.fuente === 'lecturas' && f.tope) {
      ctx.addIssue({ code: 'custom', message: 'Las lecturas no llevan tope.' })
    }
    if (r.fuente !== 'misas' && f.cuando) {
      ctx.addIssue({ code: 'custom', message: 'Ese filtro solo aplica a misas.' })
    }
  })

export type Receta = z.infer<typeof RecetaEsquema>

/** Lo que la IA devolvió, ya parseado como JSON, o un motivo para pedir reformular. */
export function validarReceta(
  crudo: unknown
): { ok: true; receta: Receta } | { ok: false; motivo: string } {
  if (crudo && typeof crudo === 'object' && 'error' in crudo) {
    const m = (crudo as { error: unknown }).error
    return { ok: false, motivo: typeof m === 'string' && m ? m.slice(0, 200) : 'No pude armarlo.' }
  }
  const r = RecetaEsquema.safeParse(crudo)
  if (!r.success) return { ok: false, motivo: 'No pude armarlo con lo que la app tiene.' }
  return { ok: true, receta: r.data }
}

/** Las chips de la vista previa: lo que entendió la IA, en palabras. */
export function chipsDeReceta(r: Receta): { etiqueta: string; valor: string }[] {
  const chips: { etiqueta: string; valor: string }[] = [{ etiqueta: 'de', valor: r.fuente }]
  if (r.filtro.momento) chips.push({ etiqueta: 'momento', valor: r.filtro.momento })
  if (r.filtro.orden) chips.push({ etiqueta: 'orden', valor: r.filtro.orden.replace('_', ' ') })
  if (r.filtro.cuando) chips.push({ etiqueta: 'cuándo', valor: r.filtro.cuando })
  if (r.filtro.tope) chips.push({ etiqueta: 'top', valor: String(r.filtro.tope) })
  chips.push({ etiqueta: 'forma', valor: r.forma })
  return chips
}

/** El texto fijo que recibe el modelo. No lleva datos del coro. */
export function instruccionesParaModelo(momentos: string[]): string {
  return [
    'Convierte el pedido de un integrante de un coro católico en una receta JSON para un widget.',
    'Responde SOLO un objeto JSON con esta forma:',
    '{"nombre": string (≤40, corto, en español), "fuente": "cantos"|"misas"|"favoritas"|"lecturas",',
    ' "filtro": {"momento"?: string, "orden"?: "mas_cantados"|"menos_cantados"|"olvidados",',
    '  "cuando"?: "proximas"|"pasadas", "tope"?: entero 1-10},',
    ' "forma": "lista"|"ranking"|"agenda"|"numero"|"lecturas"}',
    'Formas válidas: cantos → ranking|lista|numero; misas → agenda|lista|numero; favoritas → lista|numero; lecturas → lecturas (las lecturas de la misa de hoy, sin filtro).',
    '"momento" y "orden" solo con cantos; "cuando" solo con misas.',
    `Momentos posibles (código): ${momentos.join(', ') || 'ninguno'}.`,
    'Si el pedido no se puede hacer con esto, responde {"error": "<explicación breve en español, tuteando>"}.',
  ].join('\n')
}

export const TOPE_PEDIDOS_DIARIOS = 10
