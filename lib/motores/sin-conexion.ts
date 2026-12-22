/**
 * La misa sin señal (piloto, 2026-12-22: P17 del grilling).
 *
 * Al abrir una misa de hoy o de una fecha que viene, el teléfono guarda sus
 * letras y acordes —YA en el tono en que se van a tocar— para leerlas si en la
 * iglesia no hay señal. Sin partituras ni audio: eso pesa megas y el PRD §16 lo
 * deja fuera hasta medir.
 *
 * Motor PURO: arma el paquete, decide qué misas se guardan y valida lo que se
 * lee del almacenamiento del teléfono. El «hoy» y el «ahora» entran como
 * parámetro.
 */
import { transponer, transponerAcorde } from './transponer'
import { tonoEnLaMisa } from './tono-en-la-misa'

/** Cuántas misas como máximo quedan en el teléfono. */
export const TOPE_GUARDADAS = 3

/** Dónde vive en `localStorage`. */
export const CLAVE_SIN_CONEXION = 'cantoral:misas-sin-conexion'

export type CantoSinConexion = {
  filaId: string
  titulo: string
  autor: string | null
  momento: string
  /** La tonalidad en que suena, si el canto declara la original. */
  tono: string | null
  /** ChordPro ya transpuesto. */
  cifrado: string
}

export type MisaSinConexion = {
  version: 1
  misaId: string
  nombre: string
  fecha: string
  celebracion: string | null
  lugar: string | null
  /** ISO: cuándo se guardó, para decirlo en pantalla. */
  guardadaEn: string
  mostrarAcordes: boolean
  /** «Acordes en Do-Re-Mi» de la persona. */
  latina: boolean
  tamanoLetra: number
  cantos: CantoSinConexion[]
}

type FilaDeMisa = {
  id: string
  cantoId: string
  titulo: string
  autor: string | null
  tonalidadOriginal: string | null
  momentoNombre: string
  tonoDeMisa: number | null
}

export function armarMisaSinConexion({
  misa,
  cifrados,
  personales,
  mostrarAcordes,
  latina,
  tamanoLetra,
  ahora,
}: {
  misa: {
    id: string
    nombre: string
    fecha: string
    celebracion: string | null
    lugar: string | null
    cantos: readonly FilaDeMisa[]
  }
  /** Cifrado por canto; el que no está, la RLS no lo dejó pasar. */
  cifrados: ReadonlyMap<string, string>
  /** Transposición personal por canto (0 si no hay). */
  personales: ReadonlyMap<string, number>
  mostrarAcordes: boolean
  latina: boolean
  tamanoLetra: number
  ahora: string
}): MisaSinConexion {
  const cantos: CantoSinConexion[] = []
  for (const fila of misa.cantos) {
    const cifrado = cifrados.get(fila.cantoId)
    if (cifrado === undefined) continue
    // La misma regla que la vista de ejecución (H27): manda el tono fijado.
    const { semitonos } = tonoEnLaMisa(fila.tonoDeMisa, personales.get(fila.cantoId) ?? 0)
    cantos.push({
      filaId: fila.id,
      titulo: fila.titulo,
      autor: fila.autor,
      momento: fila.momentoNombre,
      tono: fila.tonalidadOriginal ? transponerAcorde(fila.tonalidadOriginal, semitonos) : null,
      cifrado: transponer(cifrado, semitonos),
    })
  }
  return {
    version: 1,
    misaId: misa.id,
    nombre: misa.nombre,
    fecha: misa.fecha,
    celebracion: misa.celebracion,
    lugar: misa.lugar,
    guardadaEn: ahora,
    mostrarAcordes,
    latina,
    tamanoLetra,
    cantos,
  }
}

/** Se guarda la misa de hoy y las que vienen; una sin fecha no es «la próxima». */
export function esMisaParaGuardar(fecha: string | null, hoy: string): fecha is string {
  return fecha !== null && fecha >= hoy
}

/**
 * Lo que queda en el teléfono: sin las que ya pasaron, una por misa (la más
 * reciente) y a lo más `TOPE_GUARDADAS`, las más próximas primero.
 */
export function guardadasVigentes(lista: readonly MisaSinConexion[], hoy: string): MisaSinConexion[] {
  const porMisa = new Map<string, MisaSinConexion>()
  for (const m of lista) {
    if (!esMisaParaGuardar(m.fecha, hoy)) continue
    const previa = porMisa.get(m.misaId)
    if (!previa || m.guardadaEn > previa.guardadaEn) porMisa.set(m.misaId, m)
  }
  return [...porMisa.values()]
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .slice(0, TOPE_GUARDADAS)
}

/** Lee lo guardado sin confiar en ello: lo que no tiene la forma esperada, se ignora. */
export function leerGuardadas(texto: string | null): MisaSinConexion[] {
  if (!texto) return []
  let crudo: unknown
  try {
    crudo = JSON.parse(texto)
  } catch {
    return []
  }
  return Array.isArray(crudo) ? crudo.filter(esMisaSinConexion) : []
}

const esTexto = (v: unknown): v is string => typeof v === 'string'
const esTextoONulo = (v: unknown) => v === null || esTexto(v)

function esCantoSinConexion(v: unknown): v is CantoSinConexion {
  if (typeof v !== 'object' || v === null) return false
  const c = v as Record<string, unknown>
  return (
    esTexto(c.filaId) &&
    esTexto(c.titulo) &&
    esTextoONulo(c.autor) &&
    esTexto(c.momento) &&
    esTextoONulo(c.tono) &&
    esTexto(c.cifrado)
  )
}

function esMisaSinConexion(v: unknown): v is MisaSinConexion {
  if (typeof v !== 'object' || v === null) return false
  const m = v as Record<string, unknown>
  return (
    m.version === 1 &&
    esTexto(m.misaId) &&
    esTexto(m.nombre) &&
    esTexto(m.fecha) &&
    esTextoONulo(m.celebracion) &&
    esTextoONulo(m.lugar) &&
    esTexto(m.guardadaEn) &&
    typeof m.mostrarAcordes === 'boolean' &&
    typeof m.latina === 'boolean' &&
    typeof m.tamanoLetra === 'number' &&
    Array.isArray(m.cantos) &&
    m.cantos.every(esCantoSinConexion)
  )
}
