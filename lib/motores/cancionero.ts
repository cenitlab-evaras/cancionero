/**
 * Cancioneros personales (docs/superpowers/specs/2026-12-25-cancioneros-personales-design.md).
 *
 * Motor PURO: el programa del enlace público, el paquete para leer sin señal y
 * lo que se guarda en el teléfono. El «ahora» entra como parámetro.
 */
import { soloLetra } from './letra'
import { transponer, transponerAcorde } from './transponer'

export const TITULO_MAX = 80
export const ROTULO_MAX = 40

/** Una fila del enlace público, tal como la devuelve `cancionero_publico` (ya en camelCase). */
export type FilaPublica = {
  titulo: string
  rotulo: string | null
  letraPublica: boolean
  archivado: boolean
  /** Ya sin acordes desde la rpc; null si el canto no la publica. */
  letra: string | null
}

export type CantoDelPrograma = { titulo: string; rotulo: string | null; letra: string | null }

/** El programa público: la letra solo si el canto la publica y no está archivado. */
export function programaPublico(filas: readonly FilaPublica[]): CantoDelPrograma[] {
  return filas.map((f) => {
    const letra = f.letraPublica && !f.archivado && f.letra ? soloLetra(f.letra) : ''
    return { titulo: f.titulo, rotulo: f.rotulo, letra: letra || null }
  })
}

// ---------------------------------------------------------------------------
// Sin señal
// ---------------------------------------------------------------------------

/** Cuántos cancioneros como máximo quedan en el teléfono. */
export const TOPE_CANCIONEROS_GUARDADOS = 5

/** Dónde viven en `localStorage`. */
export const CLAVE_CANCIONEROS_SIN_CONEXION = 'cantoral:cancioneros-sin-conexion'

export type CantoDeCancioneroSinConexion = {
  filaId: string
  titulo: string
  rotulo: string | null
  /** La tonalidad en que suena, si el canto declara la original. */
  tono: string | null
  /** ChordPro ya transpuesto. */
  cifrado: string
}

export type CancioneroSinConexion = {
  version: 1
  cancioneroId: string
  titulo: string
  /** ISO: cuándo se guardó. */
  guardadoEn: string
  /** Las preferencias de lectura de quien lo guardó, como en la misa sin señal. */
  mostrarAcordes: boolean
  latina: boolean
  tamanoLetra: number
  cantos: CantoDeCancioneroSinConexion[]
}

export function armarCancioneroSinConexion(args: {
  cancioneroId: string
  titulo: string
  ahora: string
  mostrarAcordes: boolean
  latina: boolean
  tamanoLetra: number
  cantos: readonly {
    filaId: string
    titulo: string
    rotulo: string | null
    cifrado: string
    tonalidadOriginal: string | null
    transposicion: number
  }[]
}): CancioneroSinConexion {
  return {
    version: 1,
    cancioneroId: args.cancioneroId,
    titulo: args.titulo,
    guardadoEn: args.ahora,
    mostrarAcordes: args.mostrarAcordes,
    latina: args.latina,
    tamanoLetra: args.tamanoLetra,
    cantos: args.cantos.map((c) => ({
      filaId: c.filaId,
      titulo: c.titulo,
      rotulo: c.rotulo,
      tono: c.tonalidadOriginal ? transponerAcorde(c.tonalidadOriginal, c.transposicion) : null,
      cifrado: transponer(c.cifrado, c.transposicion),
    })),
  }
}

/** Uno por cancionero (el más reciente) y a lo más el tope, los guardados más recientemente primero. */
export function cancionerosVigentes(lista: readonly CancioneroSinConexion[]): CancioneroSinConexion[] {
  const porId = new Map<string, CancioneroSinConexion>()
  for (const c of lista) {
    const previo = porId.get(c.cancioneroId)
    if (!previo || c.guardadoEn > previo.guardadoEn) porId.set(c.cancioneroId, c)
  }
  return [...porId.values()]
    .sort((a, b) => b.guardadoEn.localeCompare(a.guardadoEn))
    .slice(0, TOPE_CANCIONEROS_GUARDADOS)
}

/** Lee lo guardado sin confiar en ello: lo que no tiene la forma esperada, se ignora. */
export function leerCancionerosGuardados(texto: string | null): CancioneroSinConexion[] {
  if (!texto) return []
  let crudo: unknown
  try {
    crudo = JSON.parse(texto)
  } catch {
    return []
  }
  return Array.isArray(crudo) ? crudo.filter(esCancioneroSinConexion) : []
}

const esTexto = (v: unknown): v is string => typeof v === 'string'
const esTextoONulo = (v: unknown) => v === null || esTexto(v)

function esCanto(v: unknown): v is CantoDeCancioneroSinConexion {
  if (typeof v !== 'object' || v === null) return false
  const c = v as Record<string, unknown>
  return esTexto(c.filaId) && esTexto(c.titulo) && esTextoONulo(c.rotulo) && esTextoONulo(c.tono) && esTexto(c.cifrado)
}

function esCancioneroSinConexion(v: unknown): v is CancioneroSinConexion {
  if (typeof v !== 'object' || v === null) return false
  const c = v as Record<string, unknown>
  return (
    c.version === 1 &&
    esTexto(c.cancioneroId) &&
    esTexto(c.titulo) &&
    esTexto(c.guardadoEn) &&
    typeof c.mostrarAcordes === 'boolean' &&
    typeof c.latina === 'boolean' &&
    typeof c.tamanoLetra === 'number' &&
    Array.isArray(c.cantos) &&
    c.cantos.every(esCanto)
  )
}
