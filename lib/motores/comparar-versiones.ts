import { desdeElCancionero, esLineaDeAcordes } from './acordes-sobre-letra.ts'
import { normalizarBusqueda } from './busqueda.ts'
import { transponerAcorde } from './transponer.ts'

/**
 * Comparar un canto con otra versión (2026-12-25 ·
 * docs/superpowers/specs/2026-12-25-comparar-version-design.md).
 *
 * Motor PURO: sin base, sin red, sin reloj. Recibe nuestro cifrado (ChordPro
 * americano, el guardado) y el texto que el admin pegó de otra fuente, y dice
 * QUÉ cambia, verso a verso. No guarda nada ni propone tomar nada: en la
 * primera entrega solo se miran las diferencias.
 *
 * TRES DECISIONES QUE MANDAN:
 *
 *  1. **Se compara en NUESTRO tono.** La otra casi nunca está en el tono del
 *     coro; comparada tal cual, cada acorde saldría distinto y la pantalla no
 *     diría nada. Se elige el corrimiento que más acordes hace coincidir entre
 *     versos alineados; el tono detectado de cada una solo desempata.
 *  2. **Se alinea por LETRA normalizada, no por número de línea** (el mismo
 *     criterio que el historial de `version-cifrado`): una estrofa de más
 *     arriba no puede marcar todo el resto como cambiado. La letra se compara
 *     sin tildes, mayúsculas ni signos, y con tolerancia: dos versos que
 *     comparten la mayoría de sus palabras son el mismo verso con la letra
 *     cambiada, no dos versos distintos.
 *  3. **Escribir distinto el mismo acorde no es una diferencia**: Bb y A#,
 *     F7M y Fmaj7 suenan igual.
 */

/** Todo lo que esté entre corchetes: el mismo criterio que `acordesDeCanto` (RN-16). */
const ACORDE = /\[([^\]\n]+)\]/g

/** Lo que nombra una sección y no se canta: «Coro:», «[Intro]», «Estribillo». */
const ETIQUETA =
  /^\s*[[(]?\s*(intro(?:ducci[oó]n)?|coro|estribillo|pre-?coro|puente|interludio|final|verso|estrofa|solo|outro|refr[aá]n|ant[ií]fona|respuesta|todos|solista|chorus|verse|bridge|(?:primera|segunda|tercera) parte)(?:\s*\d+)?\s*[\])]?\s*(:?)\s*(.*)$/i

/** Datos del cifrado que no son versos: «Tono: D», «Capo 2», «Cejilla: 3». */
const METADATO = /^\s*(tono|tonalidad|capo|cejilla|ritmo|key|afinaci[oó]n|tempo|bpm)\b\s*[:=]?\s*\S*\s*$/i

/**
 * La letra para comparar: la normalización de la búsqueda (sin tildes, en
 * minúsculas, la ñ se conserva) y además sin signos ni anotaciones de repetición.
 */
export function normalizarLetra(texto: string): string {
  return normalizarBusqueda(
    texto
      // «(x2)», «x3», «(bis)»: anotaciones de repetición, no letra.
      .replace(/\(?\b(x\s?\d+|bis)\b\)?/gi, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  )
}

/* ─────────────────────────── el pegado ─────────────────────────── */

type Etiqueta = { tipo: 'seccion' } | { tipo: 'resto'; resto: string } | null

/** ¿La línea es una etiqueta de sección? Si trae algo después del «:», lo devuelve. */
function leerEtiqueta(linea: string): Etiqueta {
  const m = ETIQUETA.exec(linea)
  if (!m) return null
  const dosPuntos = m[2] === ':'
  const resto = (m[3] ?? '').trim()
  if (resto === '') return { tipo: 'seccion' }
  // «Solo la letra» o «Final de la tarde» son letra: sin «:» no hay etiqueta,
  // salvo que lo que sigue sean acordes («Intro G D»).
  if (dosPuntos || esLineaDeAcordes(resto)) return { tipo: 'resto', resto }
  return null
}

/**
 * El texto pegado, como ChordPro americano.
 *
 * Entra por `desdeElCancionero` —el mismo motor del editor y del importador—,
 * después de sacar lo que lo trabaría: un encabezado «[Coro]» haría creer que el
 * texto ya es ChordPro, y los acordes sobre la letra quedarían sueltos.
 */
export function prepararPegado(texto: string): string {
  const lineas = texto.replace(/\r\n?/g, '\n').split('\n')
  const limpias = lineas.map((linea) => {
    // «[Coro]», «[Intro] G D»: un corchete al principio que no es un acorde.
    const encabezado = /^\s*\[([^\]\n]+)\]\s*(.*)$/.exec(linea)
    if (encabezado && !esLineaDeAcordes(encabezado[1]!)) {
      const resto = encabezado[2]!.trim()
      return resto !== '' && esLineaDeAcordes(resto) ? resto : ''
    }
    const etiqueta = leerEtiqueta(linea)
    if (etiqueta?.tipo === 'seccion') return ''
    if (etiqueta?.tipo === 'resto') return etiqueta.resto
    return linea
  })
  return desdeElCancionero(limpias.join('\n'))
}

/* ─────────────────────────── los versos ─────────────────────────── */

/** Un trozo de verso: el acorde (si hay) y la letra que va debajo hasta el próximo. */
export type Parte = {
  acorde: string | null
  texto: string
  /** El acorde no coincide con el del otro lado. */
  distinto: boolean
}

export type Verso = {
  /** Lo que se canta, sin acordes y con los espacios en orden. */
  letra: string
  /** Los acordes en orden; los de la otra, ya en nuestro tono. */
  acordes: string[]
  partes: Parte[]
  /** A qué estrofa pertenece, contando desde 0 en su propia versión. */
  estrofa: number
}

type VersoInterno = Verso & { clave: string }

function partesDe(linea: string): Parte[] {
  const partes: Parte[] = []
  let acorde: string | null = null
  let desde = 0
  for (const m of linea.matchAll(ACORDE)) {
    const texto = linea.slice(desde, m.index)
    if (acorde !== null || texto !== '') partes.push({ acorde, texto, distinto: false })
    acorde = m[1]!.trim()
    desde = m.index! + m[0].length
  }
  const texto = linea.slice(desde)
  if (acorde !== null || texto !== '') partes.push({ acorde, texto, distinto: false })
  return partes
}

/** Los versos de un ChordPro, agrupados en estrofas por las líneas en blanco. */
function versosDe(cifrado: string): VersoInterno[] {
  const versos: VersoInterno[] = []
  let estrofa = 0
  let estrofaConVersos = false
  const cortar = () => {
    if (estrofaConVersos) estrofa++
    estrofaConVersos = false
  }

  for (const cruda of cifrado.replace(/\r\n?/g, '\n').split('\n')) {
    const linea = cruda.trimEnd()
    if (linea.trim() === '') {
      cortar()
      continue
    }
    // Directivas ChordPro ({comment: …}, {soc}): marcan secciones, no se cantan.
    if (/^\s*\{.*\}\s*$/.test(linea)) {
      cortar()
      continue
    }
    if (METADATO.test(linea)) continue

    const partes = partesDe(linea)
    const letra = partes.map((p) => p.texto).join('').replace(/\s+/g, ' ').trim()
    const acordes = partes.flatMap((p) => (p.acorde === null ? [] : [p.acorde]))
    const clave = normalizarLetra(letra)

    if (acordes.length === 0 && (clave === '' || leerEtiqueta(letra)?.tipo === 'seccion')) {
      cortar()
      continue
    }
    versos.push({ letra, acordes, partes, estrofa, clave })
    estrofaConVersos = true
  }
  return versos
}

/* ─────────────────────────── el tono ─────────────────────────── */

const INDICE: Record<string, number> = {
  C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, F: 5, 'E#': 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11,
}
const CROMATICA = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

type Calidad = 'mayor' | 'menor' | 'disminuido'
type AcordeLeido = { raiz: number; calidad: Calidad }

function leerAcorde(acorde: string): AcordeLeido | null {
  const m = /^([A-G](?:#|b)?)(.*)$/.exec(acorde.split('/')[0]!.trim())
  if (!m) return null
  const raiz = INDICE[m[1]!]
  if (raiz === undefined) return null
  const sufijo = m[2]!
  const calidad: Calidad = /^(dim|°|ø|m7b5)/.test(sufijo)
    ? 'disminuido'
    : /^(m(?!aj)|min|-)/.test(sufijo)
      ? 'menor'
      : 'mayor'
  return { raiz, calidad }
}

/** Los acordes propios de un tono, como [intervalo, calidad]. */
const DEL_TONO: Record<'mayor' | 'menor', [number, Calidad][]> = {
  // I ii iii IV V vi vii°
  mayor: [[0, 'mayor'], [2, 'menor'], [4, 'menor'], [5, 'mayor'], [7, 'mayor'], [9, 'menor'], [11, 'disminuido']],
  // i III iv v V VI VII ii°: la dominante mayor es la de la armónica, la de siempre.
  menor: [[0, 'menor'], [3, 'mayor'], [5, 'menor'], [7, 'menor'], [7, 'mayor'], [8, 'mayor'], [10, 'mayor'], [2, 'disminuido']],
}

/**
 * El tono de un cifrado, por los acordes que usa: el tono cuyos acordes propios
 * cubren más de los que suenan, con un premio para el primero y el último
 * —un canto casi siempre empieza y termina en su tónica—. Así el relativo
 * menor (Em frente a G) se decide por cómo arranca y cómo cierra.
 */
export function detectarTono(cifrado: string): string | null {
  const leidos = [...cifrado.matchAll(ACORDE)]
    .map(([, a]) => leerAcorde(a!))
    .filter((a): a is AcordeLeido => a !== null)
  if (leidos.length === 0) return null

  const primero = leidos[0]!
  const ultimo = leidos[leidos.length - 1]!
  let mejor: { nombre: string; puntos: number } | null = null

  for (const modo of ['mayor', 'menor'] as const) {
    for (let tonica = 0; tonica < 12; tonica++) {
      const propios = DEL_TONO[modo].map(([i, c]) => ({ raiz: (tonica + i) % 12, calidad: c }))
      let puntos = 0
      for (const a of leidos) {
        if (propios.some((p) => p.raiz === a.raiz && p.calidad === a.calidad)) puntos += 1
        else if (propios.some((p) => p.raiz === a.raiz)) puntos += 0.5
      }
      const calidadTonica: Calidad = modo === 'mayor' ? 'mayor' : 'menor'
      if (primero.raiz === tonica && primero.calidad === calidadTonica) puntos += 2
      if (ultimo.raiz === tonica && ultimo.calidad === calidadTonica) puntos += 1.5
      if (!mejor || puntos > mejor.puntos) {
        mejor = { nombre: CROMATICA[tonica]! + (modo === 'menor' ? 'm' : ''), puntos }
      }
    }
  }
  return mejor!.nombre
}

/** La tónica del mayor relativo: G y Em comparten acordes y corren igual. */
function raizRelativa(tono: string): number | null {
  const a = leerAcorde(tono)
  if (!a) return null
  return a.calidad === 'menor' ? (a.raiz + 3) % 12 : a.raiz
}

/* ─────────────────────────── comparar acordes ─────────────────────────── */

/** Un acorde en su forma única: sostenidos y un solo nombre para la séptima mayor. */
function canonico(acorde: string): string {
  return transponerAcorde(acorde.trim(), 0)
    .replace(/[()]/g, '')
    .replace(/(maj7|M7|7M|7\+|Δ7?)/, 'maj7')
    .replace(/^([A-G]#?)min/, '$1m')
}

/** Subsecuencia común más larga: qué posiciones de cada lado coinciden. */
function lcs<T>(a: T[], b: T[]): { comunes: number; enA: boolean[]; enB: boolean[] } {
  const largo: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      largo[i]![j] = a[i] === b[j] ? largo[i + 1]![j + 1]! + 1 : Math.max(largo[i + 1]![j]!, largo[i]![j + 1]!)
    }
  }
  const enA = a.map(() => false)
  const enB = b.map(() => false)
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      enA[i] = true
      enB[j] = true
      i++
      j++
    } else if (largo[i + 1]![j]! >= largo[i]![j + 1]!) i++
    else j++
  }
  return { comunes: largo[0]![0]!, enA, enB }
}

/* ─────────────────────────── alinear versos ─────────────────────────── */

/** Cuánto se parecen dos versos por su letra: 0 = no son el mismo verso. */
function parecido(a: VersoInterno, b: VersoInterno): number {
  if (a.clave === '' || b.clave === '') {
    // Dos líneas de solo acordes (intros, interludios) se emparejan entre sí,
    // con poco peso para que no arrastren la alineación de la letra.
    return a.clave === '' && b.clave === '' ? 0.4 : 0
  }
  if (a.clave === b.clave) return 1
  const pa = a.clave.split(' ')
  const pb = b.clave.split(' ')
  const resto = [...pb]
  let comunes = 0
  for (const p of pa) {
    const k = resto.indexOf(p)
    if (k >= 0) {
      comunes++
      resto.splice(k, 1)
    }
  }
  const dice = (2 * comunes) / (pa.length + pb.length)
  return dice >= 0.5 ? dice : 0
}

type Par = { n: number | null; o: number | null }

/**
 * Los versos de las dos versiones emparejados para sumar el mayor parecido: es
 * la subsecuencia común de `diffLineas`, pero con letra parecida en vez de
 * idéntica. O(n·m): un cifrado largo tiene ~120 versos.
 */
function alinear(nuestra: VersoInterno[], otra: VersoInterno[]): Par[] {
  const n = nuestra.length
  const m = otra.length
  const mejor: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const p = parecido(nuestra[i]!, otra[j]!)
      mejor[i]![j] = Math.max(mejor[i + 1]![j]!, mejor[i]![j + 1]!, p > 0 ? p + mejor[i + 1]![j + 1]! : 0)
    }
  }
  const pares: Par[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    const p = parecido(nuestra[i]!, otra[j]!)
    if (p > 0 && Math.abs(mejor[i]![j]! - (p + mejor[i + 1]![j + 1]!)) < 1e-9) {
      pares.push({ n: i++, o: j++ })
    } else if (mejor[i + 1]![j]! >= mejor[i]![j + 1]!) pares.push({ n: i++, o: null })
    else pares.push({ n: null, o: j++ })
  }
  while (i < n) pares.push({ n: i++, o: null })
  while (j < m) pares.push({ n: null, o: j++ })
  return pares
}

/* ─────────────────────────── el resultado ─────────────────────────── */

/**
 * - `igual`: misma letra y mismos acordes.
 * - `acordes`: misma letra, algún acorde distinto.
 * - `letra`: la letra cambió (y quizá también algún acorde: ver `acordesDistintos`).
 * - `solo_nuestra`: la otra no tiene este verso.
 * - `solo_otra`: la otra trae un verso que nosotros no tenemos.
 */
export type TipoFila = 'igual' | 'acordes' | 'letra' | 'solo_nuestra' | 'solo_otra'

export type Fila = {
  tipo: TipoFila
  nuestra: Verso | null
  otra: Verso | null
  /** Cuántos acordes no coinciden en este verso (0 si falta un lado). */
  acordesDistintos: number
  letraDistinta: boolean
  /** Aquí empieza otra estrofa en alguna de las dos: la pantalla deja aire. */
  nuevaEstrofa: boolean
}

export type Conteo = {
  acordesDistintos: number
  versosConAcordesDistintos: number
  cambiosDeLetra: number
  estrofasMasEnLaOtra: number
  estrofasMenosEnLaOtra: number
  versosMasEnLaOtra: number
  versosMenosEnLaOtra: number
}

export type Comparacion = {
  /** El pegado no traía nada que comparar. */
  vacia: boolean
  /** Nuestro tono: el declarado del canto o, sin él, el detectado. */
  tonoNuestra: string | null
  /** El tono en que vino escrita la otra. */
  tonoOtra: string | null
  /** Semitonos que se le sumaron a la otra para llevarla a nuestro tono (0..11). */
  semitonos: number
  otraSinAcordes: boolean
  nuestraSinAcordes: boolean
  filas: Fila[]
  conteo: Conteo
  /** «3 acordes distintos · 1 estrofa más en la otra». */
  resumen: string
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

function armarResumen(c: Conteo, otraSinAcordes: boolean, nuestraSinAcordes: boolean): string {
  const partes: string[] = []
  if (otraSinAcordes) partes.push('La otra no trae acordes')
  else if (nuestraSinAcordes) partes.push('Nuestra versión no tiene acordes')
  const diferencias = [
    c.acordesDistintos && plural(c.acordesDistintos, 'acorde distinto', 'acordes distintos'),
    c.cambiosDeLetra && plural(c.cambiosDeLetra, 'cambio de letra', 'cambios de letra'),
    c.estrofasMasEnLaOtra && plural(c.estrofasMasEnLaOtra, 'estrofa más en la otra', 'estrofas más en la otra'),
    c.estrofasMenosEnLaOtra &&
      plural(c.estrofasMenosEnLaOtra, 'estrofa menos en la otra', 'estrofas menos en la otra'),
    c.versosMasEnLaOtra && plural(c.versosMasEnLaOtra, 'verso más en la otra', 'versos más en la otra'),
    c.versosMenosEnLaOtra && plural(c.versosMenosEnLaOtra, 'verso menos en la otra', 'versos menos en la otra'),
  ].filter((d): d is string => typeof d === 'string')
  if (diferencias.length > 0) return [...partes, ...diferencias].join(' · ')
  if (partes.length > 0) return [...partes, 'misma letra'].join(' · ')
  return 'Iguales: mismos acordes y misma letra'
}

/** Las estrofas con letra cuyos versos con letra quedaron TODOS sin pareja. */
function estrofasEnteras(versos: VersoInterno[], emparejado: boolean[]): Set<number> {
  const conLetra = new Map<number, boolean>()
  versos.forEach((v, k) => {
    if (v.clave === '') return
    conLetra.set(v.estrofa, (conLetra.get(v.estrofa) ?? true) && !emparejado[k])
  })
  return new Set([...conLetra].filter(([, sola]) => sola).map(([e]) => e))
}

const sinClave = ({ letra, acordes, partes, estrofa }: VersoInterno): Verso => ({
  letra,
  acordes,
  partes: partes.map((p) => ({ ...p })),
  estrofa,
})

export function compararVersiones({
  nuestra,
  otra,
  tonoNuestra = null,
}: {
  /** Nuestro cifrado, tal como está guardado (ChordPro americano). */
  nuestra: string
  /** Lo que se pegó: acordes sobre letra, ChordPro o notación latina. */
  otra: string
  /** La tonalidad declarada del canto, si la tiene. */
  tonoNuestra?: string | null
}): Comparacion {
  const versosN = versosDe(nuestra)
  const cifradoOtra = prepararPegado(otra)
  const versosO = versosDe(cifradoOtra)

  const otraSinAcordes = versosO.every((v) => v.acordes.length === 0)
  const nuestraSinAcordes = versosN.every((v) => v.acordes.length === 0)
  const tonoN = tonoNuestra ?? detectarTono(nuestra)

  if (versosO.length === 0) {
    const conteo: Conteo = {
      acordesDistintos: 0,
      versosConAcordesDistintos: 0,
      cambiosDeLetra: 0,
      estrofasMasEnLaOtra: 0,
      estrofasMenosEnLaOtra: 0,
      versosMasEnLaOtra: 0,
      versosMenosEnLaOtra: 0,
    }
    return {
      vacia: true,
      tonoNuestra: tonoN,
      tonoOtra: null,
      semitonos: 0,
      otraSinAcordes,
      nuestraSinAcordes,
      filas: [],
      conteo,
      resumen: '',
    }
  }

  const pares = alinear(versosN, versosO)
  const compararAcordes = !otraSinAcordes && !nuestraSinAcordes

  // El corrimiento: el que más acordes hace coincidir entre versos alineados.
  // Empata el que dicen los tonos detectados y, si no, el 0.
  const tonoODetectado = detectarTono(cifradoOtra)
  const raizN = tonoN ? raizRelativa(tonoN) : null
  const raizO = tonoODetectado ? raizRelativa(tonoODetectado) : null
  const preferido = raizN !== null && raizO !== null ? (((raizN - raizO) % 12) + 12) % 12 : 0
  let semitonos = preferido
  if (compararAcordes) {
    const emparejados = pares.filter(
      (p): p is { n: number; o: number } => p.n !== null && p.o !== null
    )
    const canonN = emparejados.map((p) => versosN[p.n]!.acordes.map(canonico))
    let mejorPuntos = -1
    for (const s of [preferido, ...Array.from({ length: 12 }, (_, k) => k).filter((k) => k !== preferido)]) {
      let puntos = 0
      emparejados.forEach((p, k) => {
        const o = versosO[p.o]!.acordes.map((a) => canonico(transponerAcorde(a, s)))
        puntos += lcs(canonN[k]!, o).comunes
      })
      if (puntos > mejorPuntos) {
        mejorPuntos = puntos
        semitonos = s
      }
    }
  } else if (otraSinAcordes) {
    semitonos = 0
  }

  // La otra, ya en nuestro tono: es lo que se muestra y lo que se compara.
  for (const v of versosO) {
    v.partes = v.partes.map((p) => ({ ...p, acorde: p.acorde === null ? null : transponerAcorde(p.acorde, semitonos) }))
    v.acordes = v.acordes.map((a) => transponerAcorde(a, semitonos))
  }

  const tonoOtra = otraSinAcordes
    ? null
    : tonoN && compararAcordes
      ? transponerAcorde(tonoN, -semitonos)
      : tonoODetectado

  const emparejadoN = versosN.map(() => false)
  const emparejadoO = versosO.map(() => false)
  for (const p of pares) {
    if (p.n !== null && p.o !== null) {
      emparejadoN[p.n] = true
      emparejadoO[p.o] = true
    }
  }
  const enterasO = estrofasEnteras(versosO, emparejadoO)
  const enterasN = estrofasEnteras(versosN, emparejadoN)

  const conteo: Conteo = {
    acordesDistintos: 0,
    versosConAcordesDistintos: 0,
    cambiosDeLetra: 0,
    estrofasMasEnLaOtra: enterasO.size,
    estrofasMenosEnLaOtra: enterasN.size,
    versosMasEnLaOtra: 0,
    versosMenosEnLaOtra: 0,
  }

  const filas: Fila[] = []
  let previaN: number | null = null
  let previaO: number | null = null

  for (const par of pares) {
    const vn = par.n !== null ? sinClave(versosN[par.n]!) : null
    const vo = par.o !== null ? sinClave(versosO[par.o]!) : null

    const nuevaEstrofa =
      filas.length > 0 &&
      ((vn !== null && previaN !== null && vn.estrofa !== previaN) ||
        (vo !== null && previaO !== null && vo.estrofa !== previaO))
    if (vn) previaN = vn.estrofa
    if (vo) previaO = vo.estrofa

    if (vn && vo) {
      const letraDistinta = versosN[par.n!]!.clave !== versosO[par.o!]!.clave
      let distintos = 0
      if (compararAcordes) {
        const r = lcs(vn.acordes.map(canonico), vo.acordes.map(canonico))
        distintos = Math.max(vn.acordes.length, vo.acordes.length) - r.comunes
        if (distintos > 0) {
          marcar(vn.partes, r.enA)
          marcar(vo.partes, r.enB)
        }
      }
      conteo.acordesDistintos += distintos
      if (distintos > 0) conteo.versosConAcordesDistintos++
      if (letraDistinta) conteo.cambiosDeLetra++
      filas.push({
        tipo: letraDistinta ? 'letra' : distintos > 0 ? 'acordes' : 'igual',
        nuestra: vn,
        otra: vo,
        acordesDistintos: distintos,
        letraDistinta,
        nuevaEstrofa,
      })
    } else if (vn) {
      // Las líneas de solo acordes sin pareja se muestran, pero no cuentan como
      // versos: un intro de menos no es una diferencia de letra.
      if (versosN[par.n!]!.clave !== '' && !enterasN.has(vn.estrofa)) conteo.versosMenosEnLaOtra++
      filas.push({ tipo: 'solo_nuestra', nuestra: vn, otra: null, acordesDistintos: 0, letraDistinta: false, nuevaEstrofa })
    } else if (vo) {
      if (versosO[par.o!]!.clave !== '' && !enterasO.has(vo.estrofa)) conteo.versosMasEnLaOtra++
      filas.push({ tipo: 'solo_otra', nuestra: null, otra: vo, acordesDistintos: 0, letraDistinta: false, nuevaEstrofa })
    }
  }

  return {
    vacia: false,
    tonoNuestra: tonoN,
    tonoOtra,
    semitonos,
    otraSinAcordes,
    nuestraSinAcordes,
    filas,
    conteo,
    resumen: armarResumen(conteo, otraSinAcordes, nuestraSinAcordes),
  }
}

/** Marca en las partes los acordes que NO están en la subsecuencia común. */
function marcar(partes: Parte[], coincide: boolean[]) {
  let k = 0
  for (const p of partes) {
    if (p.acorde === null) continue
    p.distinto = !coincide[k]
    k++
  }
}
