/**
 * Por qué un canto calza con la misa — paso 4, fase 3 (2026-12-28).
 *
 * Motor PURO. Cruza los datos litúrgicos de un canto (tiempos, ocasiones y
 * citas, columnas de `cantos`) con el día litúrgico de la fecha de la misa y
 * las lecturas que el director cargó.
 *
 * EXPLICABLE EN UNA PALABRA, como pide §10 para toda recomendación: devuelve
 * la razón (la cita, la ocasión o el tiempo) o `null`. No hay puntajes. El
 * armador pone arriba los que tienen razón y muestra esa razón al lado; dentro
 * de cada grupo manda el orden de siempre (lo que hace más que no se canta).
 *
 * Prioridad: la cita que coincide con las lecturas de esa misa es lo más propio
 * del domingo; después la ocasión del día (mariano para la Virgen del Carmen);
 * después el tiempo litúrgico.
 */

import { NOMBRE_DEL_TIEMPO, type DiaLiturgico, type Tiempo } from './tiempo-liturgico.ts'
import type { TipoDeLectura } from './lecturas.ts'

export type DatosLiturgicos = { tiempos: string[]; ocasiones: string[]; citas: string[] }
export type LecturaDeLaMisa = { tipo: TipoDeLectura; referencia: string }

export const NOMBRE_DE_OCASION: Record<string, string> = {
  mariano: 'Mariano',
  eucaristia: 'Eucaristía',
  trinidad: 'Trinidad',
  sagrado_corazon: 'Sagrado Corazón',
  cristo_rey: 'Cristo Rey',
  san_jose: 'San José',
  misiones: 'Misiones',
  patria: 'Patria',
  santos: 'Santos',
  difuntos: 'Difuntos',
  matrimonio: 'Matrimonio',
  secuencia: 'Secuencia',
}

/** Qué ocasiones se celebran ese día, según su nombre. */
const OCASION_POR_DIA: Record<string, string> = {
  'Santa María, Madre de Dios': 'mariano',
  'Virgen del Carmen': 'mariano',
  'Asunción de la Virgen': 'mariano',
  'Inmaculada Concepción': 'mariano',
  'Corpus Christi': 'eucaristia',
  'Jueves Santo': 'eucaristia',
  'Santísima Trinidad': 'trinidad',
  'Sagrado Corazón de Jesús': 'sagrado_corazon',
  'Jesucristo, Rey del Universo': 'cristo_rey',
  'San José': 'san_jose',
  'Todos los Santos': 'santos',
}

export function ocasionesDelDia(dia: DiaLiturgico): string[] {
  const o = OCASION_POR_DIA[dia.nombre]
  return o ? [o] : []
}

/**
 * Los libros, por su nombre normalizado (sin tildes, en minúscula). Cada uno
 * lista las formas en que llega: la abreviatura de Material de Coro y el
 * nombre completo que trae Iglesia.cl.
 */
const LIBROS: Record<string, string[]> = {
  genesis: ['gn', 'gen'],
  exodo: ['ex'],
  levitico: ['lv'],
  numeros: ['nm', 'num'],
  deuteronomio: ['dt'],
  josue: ['jos'],
  jueces: ['jue', 'jc'],
  rut: ['rt'],
  samuel: ['s', 'sm', 'sam'],
  reyes: ['r', 're', 'rey'],
  cronicas: ['cro', 'cr'],
  esdras: ['esd'],
  nehemias: ['neh'],
  tobias: ['tb', 'tob'],
  judit: ['jdt'],
  ester: ['est'],
  macabeos: ['mac'],
  job: ['jb'],
  salmos: ['sal', 'salmo'],
  proverbios: ['prov', 'pr'],
  eclesiastes: ['ecl', 'qo'],
  cantar: ['cant', 'ct', 'cantar de los cantares'],
  sabiduria: ['sab', 'sb'],
  eclesiastico: ['eclo', 'si', 'sir', 'sirac', 'siracida'],
  isaias: ['is'],
  jeremias: ['jr', 'jer'],
  lamentaciones: ['lam'],
  baruc: ['bar', 'ba'],
  ezequiel: ['ez'],
  daniel: ['dn', 'dan'],
  oseas: ['os'],
  joel: ['jl'],
  amos: ['am'],
  abdias: ['abd'],
  jonas: ['jon'],
  miqueas: ['miq'],
  nahum: ['nah'],
  habacuc: ['hab'],
  sofonias: ['sof'],
  ageo: ['ag'],
  zacarias: ['zac'],
  malaquias: ['mal'],
  mateo: ['mt'],
  marcos: ['mc'],
  lucas: ['lc'],
  juan: ['jn'],
  hechos: ['hch', 'hechos de los apostoles'],
  romanos: ['rm', 'rom'],
  corintios: ['co', 'cor'],
  galatas: ['ga', 'gal'],
  efesios: ['ef'],
  filipenses: ['flp', 'fil'],
  colosenses: ['col'],
  tesalonicenses: ['ts', 'tes'],
  timoteo: ['tm', 'tim'],
  tito: ['tit', 'tt'],
  filemon: ['flm'],
  hebreos: ['hb', 'heb'],
  santiago: ['st', 'sant'],
  pedro: ['p', 'pe', 'pd'],
  judas: ['jds', 'jud'],
  apocalipsis: ['ap'],
}

const LIBRO_DE = new Map<string, string>()
for (const [libro, formas] of Object.entries(LIBROS)) {
  LIBRO_DE.set(libro, libro)
  for (const f of formas) LIBRO_DE.set(f, libro)
}

function normal(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase()
    .trim()
}

/**
 * «Jn 6,68» → ['juan 6']; «Sal 23(22)» → ['salmos 23', 'salmos 22'] (las dos
 * numeraciones de los salmos). El salmo responsorial llega solo con el número
 * («144, 8-9»): con `tipo` 'salmo' se lee como Salmos. Lo que no se reconoce
 * devuelve una lista vacía: mejor no sugerir que sugerir por error.
 */
export function capituloDe(cita: string, tipo?: TipoDeLectura): string[] {
  const texto = normal(cita)
  if (tipo === 'salmo') {
    const solo = texto.match(/^(?:sal(?:mo)?\s*)?(\d+)(?:\s*\((\d+)\))?/)
    if (solo) return [solo[1], solo[2]].filter(Boolean).map((n) => `salmos ${Number(n)}`)
  }
  const m = texto.match(/^([123])?\s*([a-zñ ]+?)\.?\s+(\d+)(?:\s*\((\d+)\))?/)
  if (!m) return []
  const libro = LIBRO_DE.get(m[2].trim())
  if (!libro) return []
  const prefijo = m[1] ? `${m[1]} ` : ''
  return [m[3], m[4]].filter(Boolean).map((n) => `${prefijo}${libro} ${Number(n)}`)
}

export function porQueCalza(
  canto: DatosLiturgicos,
  dia: DiaLiturgico,
  lecturas: LecturaDeLaMisa[]
): string | null {
  if (lecturas.length > 0 && canto.citas.length > 0) {
    const delDia = new Set(lecturas.flatMap((l) => capituloDe(l.referencia, l.tipo)))
    const cita = canto.citas.find((c) => capituloDe(c).some((k) => delDia.has(k)))
    if (cita) return cita
  }

  const ocasion = ocasionesDelDia(dia).find((o) => canto.ocasiones.includes(o))
  if (ocasion) return NOMBRE_DE_OCASION[ocasion] ?? ocasion

  if (canto.tiempos.includes(dia.tiempo)) return NOMBRE_DEL_TIEMPO[dia.tiempo as Tiempo]

  return null
}
