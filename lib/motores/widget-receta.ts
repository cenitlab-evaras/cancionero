import { z } from 'zod'
import { TITULO_MAX } from './cancionero'

/**
 * La receta de un widget de Hoy (2026-12-24).
 * Diseño: docs/superpowers/specs/2026-12-24-widgets-hoy-ia-design.md
 *
 * La IA solo propone una receta; este esquema decide si sirve. Una receta que
 * no calza no se guarda. Puro: sin red, sin Supabase, sin reloj.
 */

export const FUENTES = ['cantos', 'misas', 'favoritas', 'lecturas', 'proxima_misa', 'inscripciones', 'celebracion'] as const
export const FORMAS = ['lista', 'ranking', 'agenda', 'numero', 'lecturas', 'playlist', 'inscripcion', 'escena'] as const
/** Las celebraciones del catálogo (migración 20261224020000). */
export const CELEBRACIONES = ['matrimonio', 'bautizo'] as const
export type Fuente = (typeof FUENTES)[number]
export type Forma = (typeof FORMAS)[number]

/** Qué formas tienen sentido para cada fuente. */
export const FORMAS_DE: Record<Fuente, readonly Forma[]> = {
  cantos: ['ranking', 'lista', 'numero'],
  misas: ['agenda', 'lista', 'numero'],
  favoritas: ['lista', 'numero'],
  /** Las lecturas del día (Eucaristía Diaria): una sola forma. */
  lecturas: ['lecturas'],
  /** Los cantos de la próxima misa, en orden: la playlist del domingo. */
  proxima_misa: ['playlist'],
  /** Las próximas misas con «Me anoto». */
  inscripciones: ['inscripcion'],
  /** Los cantos marcados para matrimonio o bautizo, agrupados por momento. */
  celebracion: ['escena'],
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
        /** celebracion: cuál (obligatorio para esa fuente). */
        celebracion: z.enum(CELEBRACIONES).optional(),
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
    if ((r.fuente === 'lecturas' || r.fuente === 'proxima_misa') && f.tope) {
      ctx.addIssue({ code: 'custom', message: 'Las lecturas no llevan tope.' })
    }
    if (r.fuente !== 'misas' && f.cuando) {
      ctx.addIssue({ code: 'custom', message: 'Ese filtro solo aplica a misas.' })
    }
    if ((r.fuente === 'celebracion') !== !!f.celebracion) {
      ctx.addIssue({ code: 'custom', message: 'La celebración va solo, y siempre, con su fuente.' })
    }
  })

export type Receta = z.infer<typeof RecetaEsquema>

/**
 * Un mensaje que cabe en `max` letras sin quedar cortado a media palabra: si no
 * cabe, se corta en la última palabra entera y se agrega «…».
 */
export function recortarMotivo(texto: string, max = 200): string {
  if (texto.length <= max) return texto
  const corte = texto.slice(0, max - 1)
  const espacio = corte.lastIndexOf(' ')
  const base = espacio > 0 ? corte.slice(0, espacio) : corte
  return `${base.replace(/[\s,;:.]+$/, '')}…`
}

/**
 * Si la IA entendió que la persona quiere ARMAR un cancionero, responde
 * `{"cancionero": "<título>"}`: devuelve el título recortado (1 a 80 letras), o
 * null si la respuesta no es eso.
 */
export function pedidoDeCancionero(crudo: unknown): string | null {
  if (!crudo || typeof crudo !== 'object' || !('cancionero' in crudo)) return null
  const t = (crudo as { cancionero: unknown }).cancionero
  if (typeof t !== 'string') return null
  const titulo = t.trim()
  return titulo.length >= 1 && titulo.length <= TITULO_MAX ? titulo : null
}

/** Lo que la IA devolvió, ya parseado como JSON, o un motivo para pedir reformular. */
export function validarReceta(
  crudo: unknown
): { ok: true; receta: Receta } | { ok: false; motivo: string } {
  if (crudo && typeof crudo === 'object' && 'error' in crudo) {
    const m = (crudo as { error: unknown }).error
    return { ok: false, motivo: typeof m === 'string' && m ? recortarMotivo(m) : 'No pude armarlo.' }
  }
  const r = RecetaEsquema.safeParse(crudo)
  if (!r.success) return { ok: false, motivo: 'No pude armarlo con lo que la app tiene.' }
  return { ok: true, receta: { ...r.data, nombre: acortarNombre(r.data.nombre) } }
}

/** Las chips de la vista previa: lo que entendió la IA, en palabras. */
export function chipsDeReceta(r: Receta): { etiqueta: string; valor: string }[] {
  const chips: { etiqueta: string; valor: string }[] = [{ etiqueta: 'de', valor: r.fuente }]
  if (r.filtro.momento) chips.push({ etiqueta: 'momento', valor: r.filtro.momento })
  if (r.filtro.orden) chips.push({ etiqueta: 'orden', valor: r.filtro.orden.replace('_', ' ') })
  if (r.filtro.cuando) chips.push({ etiqueta: 'cuándo', valor: r.filtro.cuando })
  if (r.filtro.celebracion) chips.push({ etiqueta: 'para', valor: r.filtro.celebracion })
  if (r.filtro.tope) chips.push({ etiqueta: 'top', valor: String(r.filtro.tope) })
  chips.push({ etiqueta: 'forma', valor: r.forma })
  return chips
}

/** El texto fijo que recibe el modelo. No lleva datos del coro. */
export function instruccionesParaModelo(momentos: string[]): string {
  return [
    'Convierte el pedido de un integrante de un coro católico en una receta JSON para un widget.',
    'Responde SOLO un objeto JSON con esta forma:',
    '{"nombre": string (2 a 3 palabras, máximo 24 letras, en español, sin números ni «Top»; ej. "Más cantadas", "Lecturas de hoy", "Próximas celebraciones"), "fuente": "cantos"|"misas"|"favoritas"|"lecturas"|"proxima_misa"|"inscripciones"|"celebracion",',
    ' "filtro": {"momento"?: string, "orden"?: "mas_cantados"|"menos_cantados"|"olvidados",',
    '  "cuando"?: "proximas"|"pasadas", "celebracion"?: "matrimonio"|"bautizo", "tope"?: entero 1-10},',
    ' "forma": "lista"|"ranking"|"agenda"|"numero"|"lecturas"|"playlist"|"inscripcion"|"escena"}',
    'Formas válidas: cantos → ranking|lista|numero; misas → agenda|lista|numero; favoritas → lista|numero; lecturas → lecturas (las lecturas de la misa de hoy, sin filtro);',
    ' proxima_misa → playlist (los cantos de la próxima misa en orden, sin filtro); inscripciones → inscripcion (anotarse a las próximas misas; tope opcional);',
    ' celebracion → escena (los cantos para un matrimonio o un bautizo, agrupados por momento; "celebracion" obligatorio; tope opcional, por momento).',
    '"momento" y "orden" solo con cantos; "cuando" solo con misas.',
    `Momentos posibles (código): ${momentos.join(', ') || 'ninguno'}.`,
    'Si el pedido es armar o crear un cancionero o una lista de cantos para una ocasión, responde {"cancionero": "<título corto en español, máximo 80 letras>"}.',
    'Si el pedido no se puede hacer con esto, responde {"error": "<explicación breve en español, tuteando, de máximo 160 letras>"}.',
  ].join('\n')
}

export const TOPE_PEDIDOS_DIARIOS = 10

export const LARGO_NOMBRE = 24

/**
 * El título del widget, corto (el dueño, 2026-12-24): sin «Top N» al inicio y
 * cortado en una palabra entera antes de 24 letras. La IA ya lo pide corto;
 * esto lo asegura aunque no obedezca.
 */
export function acortarNombre(nombre: string): string {
  let n = nombre.replace(/\s+/g, ' ').trim().replace(/^top\s*\d*\s*/i, '').replace(/^\d+\s+/, '')
  n = n.charAt(0).toUpperCase() + n.slice(1)
  if (n.length <= LARGO_NOMBRE) return n || nombre.trim().slice(0, LARGO_NOMBRE)
  const palabras = n.split(' ')
  let corto = ''
  for (const p of palabras) {
    const siguiente = corto ? `${corto} ${p}` : p
    if (siguiente.length > LARGO_NOMBRE) break
    corto = siguiente
  }
  // Sin cortar en «de», «en», «la»…: queda feo al final.
  const colgada = /\s+(de|del|en|la|las|el|los|y|a|que|con|para)$/i
  while (colgada.test(corto)) corto = corto.replace(colgada, '')
  return corto || n.slice(0, LARGO_NOMBRE)
}
