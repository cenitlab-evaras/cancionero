/**
 * El texto del detalle de una celebración — dirección C «Pestañas»
 * (maqueta `.maqueta/celebracion`, elegida por el dueño el 2026-12-25).
 *
 * Motor PURO: sin Supabase, sin reloj. Recibe lo que ya trajeron las consultas
 * y devuelve las frases de la pantalla. Los cinco íconos sin etiqueta de antes
 * (`ContextoMisa`) pasan a fichas con texto; los cantos se agrupan por momento
 * y Quién va tiene su pestaña. Nada de esto se guarda: se calcula al leer.
 */

import { cuerdaPorTesitura, CUERDAS_DEL_CORO, type Cuerda } from './cuerdas'
import { esTesituraValida, etiquetaTesitura } from './ficha'
import { iniciales } from './iniciales'
import { etiquetaAporte, nombreInstrumento, type Aporte, type Inscrito } from './inscripcion'

export type NivelDeComplejidad = 'baja' | 'media' | 'alta'

export type NivelConConteos = {
  nivel: NivelDeComplejidad
  enEnsayo: number
  sinCantar: number
  /** Cantos distintos de la celebración, para el «2 de 8». */
  total: number
}

/** «domingo 27 de diciembre» → «Domingo 27 de diciembre», como etiqueta. */
export function conMayuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** «Baja», «Media», «Alta». */
export function nombreDeNivel(nivel: NivelDeComplejidad): string {
  return nivel === 'alta' ? 'Alta' : nivel === 'media' ? 'Media' : 'Baja'
}

/** «Media · 2 de 8 en ensayo»: el nivel y su porqué, sin adjetivos de más. */
export function textoDeNivel({ nivel, enEnsayo, sinCantar, total }: NivelConConteos): string {
  const nombre = nombreDeNivel(nivel)
  if (nivel === 'alta') return `${nombre} · ${sinCantar} de ${total} sin cantar`
  if (nivel === 'media') return `${nombre} · ${enEnsayo} de ${total} en ensayo`
  return `${nombre} · nada en ensayo`
}

/** «2 cantan · 1 toca · 1 va»: con qué se cuenta, en una línea. */
export function resumenDeAportes(inscritos: { aporte: Aporte }[]): string {
  const cuenta = (a: Aporte) => inscritos.filter((i) => i.aporte === a).length
  const cantan = cuenta('vocal')
  const tocan = cuenta('instrumental')
  const van = cuenta('asistencia')
  const partes: string[] = []
  if (cantan) partes.push(`${cantan} ${cantan === 1 ? 'canta' : 'cantan'}`)
  if (tocan) partes.push(`${tocan} ${tocan === 1 ? 'toca' : 'tocan'}`)
  if (van) partes.push(`${van} ${van === 1 ? 'va' : 'van'}`)
  return partes.join(' · ')
}

export type Avatar = { perfilId: string; iniciales: string; nombre: string; cuerda: Cuerda | null }

/**
 * Los círculos de Quién va: iniciales y el color de la cuerda.
 *
 * La cuerda sale de la ficha (H14: solo la ve su dueño y el director) y se
 * pinta solo para quien va a CANTAR: quien toca va en neutro, como en el
 * resumen, que no lo cuenta como voz. Quien pregunta va primero.
 */
export function avataresDeAnotados(
  inscritos: Inscrito[],
  fichas: { perfilId: string; tesitura: string | null }[],
  yoId: string | null,
  maximo = 4
): { visibles: Avatar[]; resto: number } {
  const tesituraDe = new Map(fichas.map((f) => [f.perfilId, f.tesitura]))
  const ordenados = [
    ...inscritos.filter((i) => i.perfilId === yoId),
    ...inscritos.filter((i) => i.perfilId !== yoId),
  ]
  const avatares = ordenados.map((i) => {
    const t = tesituraDe.get(i.perfilId)
    const cuerda =
      i.aporte === 'vocal' && esTesituraValida(t) ? cuerdaPorTesitura(t, [...CUERDAS_DEL_CORO]) : null
    return {
      perfilId: i.perfilId,
      iniciales: iniciales(i.nombre, null),
      nombre: i.nombre?.trim() || 'Sin nombre',
      cuerda,
    }
  })
  return { visibles: avatares.slice(0, maximo), resto: Math.max(0, avatares.length - maximo) }
}

/**
 * Los cantos agrupados por momento, como el programa impreso: Entrada,
 * Gloria, Comunión… Solo se juntan los SEGUIDOS: si un momento vuelve más
 * adelante abre otro grupo, porque el orden de la celebración manda.
 */
export function agruparPorMomento<C extends { momento: string }>(cantos: C[]): { momento: string; cantos: C[] }[] {
  const grupos: { momento: string; cantos: C[] }[] = []
  for (const c of cantos) {
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && ultimo.momento === c.momento) ultimo.cantos.push(c)
    else grupos.push({ momento: c.momento, cantos: [c] })
  }
  return grupos
}

/** La ficha de Quién va junto al título: «3 van», «1 va», «Nadie anotado». */
export function textoFichaQuienVa(total: number): string {
  if (total === 0) return 'Nadie anotado'
  return `${total} ${total === 1 ? 'va' : 'van'}`
}

/**
 * Qué aporta cada uno en la lista de Quién va: su voz si canta y la ficha se
 * puede ver (H14), su instrumento si toca, «Va» si no dijo cómo.
 */
export function textoDeAporte(
  inscrito: { aporte: Aporte; instrumento: string | null },
  tesitura: string | null
): string {
  if (inscrito.aporte === 'instrumental') return nombreInstrumento(inscrito.instrumento)
  if (inscrito.aporte === 'vocal' && esTesituraValida(tesitura)) return etiquetaTesitura(tesitura)
  return etiquetaAporte(inscrito.aporte)
}

export const PESTANAS = ['cantos', 'lecturas', 'quien'] as const
export type Pestana = (typeof PESTANAS)[number]

/**
 * La pestaña elegida, desde `?pestana=` (para que «atrás» y recargar la
 * respeten). Lo que no se reconoce abre Cantos, la inicial.
 */
export function pestanaDe(valor: string | string[] | undefined | null): Pestana {
  const v = Array.isArray(valor) ? valor[0] : valor
  return (PESTANAS as readonly string[]).includes(v ?? '') ? (v as Pestana) : 'cantos'
}
