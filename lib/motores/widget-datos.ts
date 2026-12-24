import type { Receta } from './widget-receta'
import { NOMBRE_DE_PARTE, type ParteDeLectura } from './lecturas'

/**
 * Convierte filas ya leídas (con la RLS de quien mira) en lo que pinta un
 * widget. Puro: el «hoy» entra como parámetro.
 */

export type CantoParaWidget = { id: string; titulo: string; momentos: string[]; veces: number; ultima: string | null }
export type MisaParaWidget = { id: string; nombre: string; fecha: string | null; cantidadCantos: number }
export type FavoritaParaWidget = { id: string; titulo: string }

export type Pintado =
  | { forma: 'numero'; valor: number; leyenda: string }
  | { forma: 'playlist'; misa: { id: string; nombre: string; fecha: string | null } | null; filas: { id: string; href: string; texto: string; detalle: string }[] }
  | { forma: 'inscripcion'; misas: { id: string; nombre: string; fecha: string; anotado: boolean }[] }
  | { forma: 'lecturas'; partes: { nombre: string; referencia: string; texto: string }[]; fuente: string | null }
  | { forma: 'escena'; celebracion: string; grupos: { momento: string; filas: { id: string; href: string; texto: string }[] }[] }
  | { forma: 'lista' | 'ranking' | 'agenda'; filas: { id: string; href: string; texto: string; detalle: string | null }[] }

export type Fuentes = {
  cantos: CantoParaWidget[]
  misas: MisaParaWidget[]
  favoritas: FavoritaParaWidget[]
  /** Las de hoy, o null si no se pidieron o no se pudieron traer. */
  lecturas: { partes: ParteDeLectura[]; url: string } | null
  /** La de hoy o la próxima, con sus cantos en orden. */
  proximaMisa: {
    id: string
    nombre: string
    fecha: string | null
    cantos: { filaId: string; titulo: string; momento: string; momentoOrden: number; orden: number }[]
  } | null
  /** Próximas misas (desde hoy) y si quien mira ya está anotado. */
  inscripciones: { id: string; nombre: string; fecha: string | null; anotado: boolean }[]
  /** Los cantos marcados (aprobados por el director) para cada celebración, con sus momentos. */
  celebracion: { cantoId: string; titulo: string; celebracion: string; momentos: { nombre: string; orden: number }[] }[]
}

/** El grupo de los cantos marcados que todavía no tienen momento: va al final. */
const SIN_MOMENTO = 'Sin momento'

const TOPE_POR_DEFECTO = 5

export function pintarWidget(r: Receta, datos: Fuentes, hoy: string): Pintado {
  const tope = r.filtro.tope ?? TOPE_POR_DEFECTO

  if (r.fuente === 'cantos') {
    let cantos = datos.cantos
    if (r.filtro.momento) cantos = cantos.filter((c) => c.momentos.includes(r.filtro.momento!))
    const orden = r.filtro.orden ?? 'mas_cantados'
    if (orden === 'mas_cantados') cantos = [...cantos].sort((a, b) => b.veces - a.veces || a.titulo.localeCompare(b.titulo))
    if (orden === 'menos_cantados') cantos = [...cantos].sort((a, b) => a.veces - b.veces || a.titulo.localeCompare(b.titulo))
    if (orden === 'olvidados')
      cantos = [...cantos].sort((a, b) => (a.ultima ?? '').localeCompare(b.ultima ?? '') || a.titulo.localeCompare(b.titulo))
    if (r.forma === 'numero') return { forma: 'numero', valor: cantos.length, leyenda: 'cantos' }
    return {
      forma: r.forma === 'ranking' ? 'ranking' : 'lista',
      filas: cantos.slice(0, tope).map((c) => ({
        id: c.id,
        href: `/repertorio/${c.id}`,
        texto: c.titulo,
        detalle: c.veces === 1 ? '1 vez' : `${c.veces} veces`,
      })),
    }
  }

  if (r.fuente === 'misas') {
    const pasadas = r.filtro.cuando === 'pasadas'
    const misas = datos.misas
      .filter((m) => m.fecha !== null && (pasadas ? m.fecha < hoy : m.fecha >= hoy))
      .sort((a, b) => (pasadas ? b.fecha!.localeCompare(a.fecha!) : a.fecha!.localeCompare(b.fecha!)))
    if (r.forma === 'numero') return { forma: 'numero', valor: misas.length, leyenda: pasadas ? 'misas celebradas' : 'misas por delante' }
    return {
      forma: r.forma === 'agenda' ? 'agenda' : 'lista',
      filas: misas.slice(0, tope).map((m) => ({
        id: m.id,
        href: `/misas/${m.id}`,
        texto: m.nombre,
        detalle: `${m.fecha} · ${m.cantidadCantos === 1 ? '1 canto' : `${m.cantidadCantos} cantos`}`,
      })),
    }
  }

  if (r.fuente === 'proxima_misa') {
    const m = datos.proximaMisa
    return {
      forma: 'playlist',
      misa: m ? { id: m.id, nombre: m.nombre, fecha: m.fecha } : null,
      filas: m
        ? [...m.cantos]
            .sort((a, b) => a.momentoOrden - b.momentoOrden || a.orden - b.orden)
            .map((c) => ({ id: c.filaId, href: `/misas/${m.id}/${c.filaId}`, texto: c.titulo, detalle: c.momento }))
        : [],
    }
  }

  if (r.fuente === 'inscripciones') {
    return {
      forma: 'inscripcion',
      misas: datos.inscripciones
        .filter((m): m is typeof m & { fecha: string } => m.fecha !== null && m.fecha >= hoy)
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .slice(0, r.filtro.tope ?? 3),
    }
  }

  if (r.fuente === 'celebracion') {
    const cual = r.filtro.celebracion ?? ''
    // Un canto sale en cada momento suyo: la escena es para elegir por momento.
    const porMomento = new Map<string, { orden: number; filas: { id: string; href: string; texto: string }[] }>()
    for (const c of datos.celebracion) {
      if (c.celebracion !== cual) continue
      const fila = { id: c.cantoId, href: `/repertorio/${c.cantoId}`, texto: c.titulo }
      const momentos = c.momentos.length > 0 ? c.momentos : [{ nombre: SIN_MOMENTO, orden: Number.POSITIVE_INFINITY }]
      for (const m of momentos) {
        const g = porMomento.get(m.nombre) ?? { orden: m.orden, filas: [] }
        g.filas.push(fila)
        porMomento.set(m.nombre, g)
      }
    }
    return {
      forma: 'escena',
      celebracion: cual,
      grupos: [...porMomento.entries()]
        .sort((a, b) => a[1].orden - b[1].orden)
        .map(([momento, g]) => ({
          momento,
          filas: g.filas.sort((a, b) => a.texto.localeCompare(b.texto, 'es')).slice(0, r.filtro.tope ?? Infinity),
        })),
    }
  }

  if (r.fuente === 'lecturas') {
    return {
      forma: 'lecturas',
      fuente: datos.lecturas?.url ?? null,
      partes: (datos.lecturas?.partes ?? []).map((p) => ({
        nombre: NOMBRE_DE_PARTE[p.tipo],
        referencia: p.referencia,
        texto: p.texto,
      })),
    }
  }

  const favs = datos.favoritas
  if (r.forma === 'numero') return { forma: 'numero', valor: favs.length, leyenda: 'favoritas' }
  return {
    forma: 'lista',
    filas: favs.slice(0, tope).map((f) => ({ id: f.id, href: `/repertorio/${f.id}`, texto: f.titulo, detalle: null })),
  }
}
