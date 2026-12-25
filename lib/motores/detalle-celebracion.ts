/**
 * El texto del detalle de una celebración — dirección B «Hoja + panel»
 * (maqueta `.maqueta/celebracion`, elegida por el dueño el 2026-12-25).
 *
 * Motor PURO: sin Supabase, sin reloj. Recibe lo que ya trajeron las consultas
 * y devuelve las frases de la pantalla. Los cinco íconos sin etiqueta de antes
 * (`ContextoMisa`) pasan a Detalles rotulados; Quién va se compacta en
 * avatares, nombres y un resumen. Nada de esto se guarda: se calcula al leer.
 */

import { cuerdaPorTesitura, CUERDAS_DEL_CORO, type Cuerda } from './cuerdas'
import { esTesituraValida } from './ficha'
import { iniciales } from './iniciales'
import { nombreInstrumento, type Aporte, type Inscrito } from './inscripcion'

export type NivelDeComplejidad = 'baja' | 'media' | 'alta'

export type NivelConConteos = {
  nivel: NivelDeComplejidad
  enEnsayo: number
  sinCantar: number
  /** Cantos distintos de la celebración, para el «2 de 8». */
  total: number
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

/**
 * La línea de Detalles plegados en el teléfono: «Misa · Capilla San José ·
 * Coro San José · Complejidad media». Sin lugar no queda un hueco entre puntos.
 */
export function resumenDeDetalles(d: {
  tipo: string
  lugar: string | null
  coro: string
  nivel: NivelDeComplejidad
}): string {
  return [d.tipo, d.lugar?.trim() || null, d.coro, `Complejidad ${nombreDeNivel(d.nivel).toLowerCase()}`]
    .filter(Boolean)
    .join(' · ')
}

/**
 * La línea bajo el título: «8 cantos · con lecturas · 3 anotados».
 * `anotados` en `null` = quien mira todavía no puede ver quiénes van, y la
 * cuenta no se adelanta.
 */
export function lineaDeCabecera(d: { cantos: number; conLecturas: boolean; anotados: number | null }): string {
  const partes = [d.cantos === 0 ? 'Sin cantos' : d.cantos === 1 ? '1 canto' : `${d.cantos} cantos`]
  if (d.conLecturas) partes.push('con lecturas')
  if (d.anotados) partes.push(`${d.anotados} ${d.anotados === 1 ? 'anotado' : 'anotados'}`)
  return partes.join(' · ')
}

function primerNombre(nombre: string | null): string {
  return nombre?.trim().split(/\s+/)[0] || 'Alguien'
}

function unir(partes: string[]): string {
  if (partes.length <= 1) return partes.join('')
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

/**
 * «Marta, Javier y Camila» — los nombres de pila de quienes van. Quien
 * pregunta va primero y se dice «Tú». Con más de `maximo`, los primeros y
 * «N más»: la lista completa está a un toque.
 */
export function nombresDeAnotados(personas: { nombre: string | null; esYo?: boolean }[], maximo = 3): string {
  const ordenadas = [...personas.filter((p) => p.esYo), ...personas.filter((p) => !p.esYo)]
  const nombres = ordenadas.map((p) => (p.esYo ? 'Tú' : primerNombre(p.nombre)))
  if (nombres.length <= maximo) return unir(nombres)
  const vistos = nombres.slice(0, maximo - 1)
  return unir([...vistos, `${nombres.length - vistos.length} más`])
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

/** Lo que dice el botón: «Anotarme», o lo que ya elegiste. */
export function textoDeMiInscripcion(mia: { aporte: Aporte; instrumento: string | null } | null): string {
  if (!mia) return 'Anotarme'
  if (mia.aporte === 'vocal') return 'Voy a cantar'
  if (mia.aporte === 'instrumental') return `Voy con ${nombreInstrumento(mia.instrumento).toLowerCase()}`
  return 'Voy'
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
