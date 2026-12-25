/**
 * El gasto de IA leído para el panel del admin — docs/superpowers/specs/2026-12-25-gasto-ia-design.md
 *
 * Motor puro: sin red ni reloj (el «hoy» entra como `YYYY-MM-DD` del coro).
 * Agrupa las filas de `ia_consumo` por hora, día, semana o mes, calcula los
 * totales de Hoy · Esta semana · Este mes, el ritmo y la proyección a fin de
 * mes, para cuántos días alcanza el saldo y en qué punto del tope se está.
 * Nada de esto se guarda: se calcula al leer.
 *
 * Los días, semanas (de lunes a domingo) y meses son los de Chile, igual que
 * los cuentan `ia_puede_gastar()` y el cupo diario en la base.
 */
import { fechaEnZona, moverDia, ZONA_DEL_CORO } from './fecha'

export type FilaConsumo = {
  /** `created_at` de la fila (ISO con zona). */
  creadoEn: string
  costoUsd: number
  perfilId: string | null
}

export type TipoPeriodo = 'dia' | 'semana' | 'mes' | 'año' | 'rango'
export type Escala = 'hora' | 'dia' | 'semana' | 'mes'

export type Periodo = {
  tipo: TipoPeriodo
  /** Primer día, `YYYY-MM-DD`, incluido. */
  desde: string
  /** Último día, `YYYY-MM-DD`, incluido. */
  hasta: string
  escala: Escala
}

export type Cubeta = { clave: string; etiqueta: string }
export type Barra = Cubeta & { costoUsd: number; pedidos: number }

/** Redondeo a 8 decimales (la precisión de la base): evita 0,060000000001. */
function a8(n: number): number {
  return Math.round(n * 1e8) / 1e8
}

function comoDiaUTC(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d))
}

function esDiaValido(iso: string | undefined): iso is string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const d = comoDiaUTC(iso)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso
}

function diasEntre(desde: string, hasta: string): number {
  return Math.round((comoDiaUTC(hasta).getTime() - comoDiaUTC(desde).getTime()) / 86_400_000)
}

/** El lunes de la semana de `iso`. */
function lunesDe(iso: string): string {
  const dia = comoDiaUTC(iso).getUTCDay() // 0 = domingo
  return moverDia(iso, dia === 0 ? -6 : 1 - dia)
}

function diasDelMesDe(iso: string): number {
  const [a, m] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m, 0)).getUTCDate()
}

function ultimoDelMes(iso: string): string {
  return `${iso.slice(0, 7)}-${String(diasDelMesDe(iso)).padStart(2, '0')}`
}

/** Un rango largo se recorta a diez años: más no cabe en un gráfico. */
const DIAS_MAXIMOS = 3660

export function periodo(tipo: TipoPeriodo, hoy: string, rango?: { desde?: string; hasta?: string }): Periodo {
  switch (tipo) {
    case 'dia':
      return { tipo, desde: hoy, hasta: hoy, escala: 'hora' }
    case 'semana': {
      const lunes = lunesDe(hoy)
      return { tipo, desde: lunes, hasta: moverDia(lunes, 6), escala: 'dia' }
    }
    case 'año':
      return { tipo, desde: `${hoy.slice(0, 4)}-01-01`, hasta: `${hoy.slice(0, 4)}-12-31`, escala: 'mes' }
    case 'rango': {
      if (!esDiaValido(rango?.desde) || !esDiaValido(rango?.hasta)) return periodo('mes', hoy)
      let [desde, hasta] = [rango.desde, rango.hasta]
      if (desde > hasta) [desde, hasta] = [hasta, desde]
      if (diasEntre(desde, hasta) > DIAS_MAXIMOS) desde = moverDia(hasta, -DIAS_MAXIMOS)
      const dias = diasEntre(desde, hasta) + 1
      const escala: Escala = dias <= 62 ? 'dia' : dias <= 200 ? 'semana' : 'mes'
      return { tipo, desde, hasta, escala }
    }
    case 'mes':
    default:
      return { tipo: 'mes', desde: `${hoy.slice(0, 7)}-01`, hasta: ultimoDelMes(hoy), escala: 'dia' }
  }
}

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

function etiquetaDia(iso: string): string {
  return String(Number(iso.slice(8, 10)))
}

function etiquetaSemana(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${MESES_CORTOS[Number(iso.slice(5, 7)) - 1]}`
}

function etiquetaMes(clave: string): string {
  return MESES_CORTOS[Number(clave.slice(5, 7)) - 1]
}

function diaCorto(iso: string, conAnio = false): string {
  return `${Number(iso.slice(8, 10))} ${MESES_CORTOS[Number(iso.slice(5, 7)) - 1]}${conAnio ? ` ${iso.slice(0, 4)}` : ''}`
}

const NOMBRE_ESCALA: Record<Escala, string> = { hora: 'por hora', dia: 'por día', semana: 'por semana', mes: 'por mes' }

/** «Diciembre 2026», «Semana del 21 al 27 dic», «2026, por mes»: el título del gráfico. */
export function nombreDelPeriodo(p: Periodo): string {
  if (p.tipo === 'dia') return `${diaCorto(p.desde, true)}, por hora`
  if (p.tipo === 'semana') {
    const mismoMes = p.desde.slice(0, 7) === p.hasta.slice(0, 7)
    return `Semana del ${mismoMes ? Number(p.desde.slice(8, 10)) : diaCorto(p.desde)} al ${diaCorto(p.hasta)}`
  }
  if (p.tipo === 'mes') {
    const mes = MESES[Number(p.desde.slice(5, 7)) - 1]
    return `${mes[0].toUpperCase()}${mes.slice(1)} ${p.desde.slice(0, 4)}`
  }
  if (p.tipo === 'año') return `${p.desde.slice(0, 4)}, por mes`
  return `${diaCorto(p.desde, true)} – ${diaCorto(p.hasta, true)}, ${NOMBRE_ESCALA[p.escala]}`
}

export function cubetas(p: Periodo): Cubeta[] {
  const fuera: Cubeta[] = []
  if (p.escala === 'hora') {
    for (let h = 0; h < 24; h++) {
      const clave = String(h).padStart(2, '0')
      fuera.push({ clave, etiqueta: `${h} h` })
    }
    return fuera
  }
  if (p.escala === 'dia') {
    for (let d = p.desde; d <= p.hasta; d = moverDia(d, 1)) fuera.push({ clave: d, etiqueta: etiquetaDia(d) })
    return fuera
  }
  if (p.escala === 'semana') {
    for (let d = lunesDe(p.desde); d <= p.hasta; d = moverDia(d, 7)) fuera.push({ clave: d, etiqueta: etiquetaSemana(d) })
    return fuera
  }
  let [a, m] = p.desde.slice(0, 7).split('-').map(Number)
  const fin = p.hasta.slice(0, 7)
  for (;;) {
    const clave = `${a}-${String(m).padStart(2, '0')}`
    if (clave > fin) break
    fuera.push({ clave, etiqueta: etiquetaMes(clave) })
    m++
    if (m > 12) {
      m = 1
      a++
    }
  }
  return fuera
}

const formatoHora = new Intl.DateTimeFormat('en-GB', { timeZone: ZONA_DEL_CORO, hour: '2-digit', hourCycle: 'h23' })

function diaDe(f: FilaConsumo): string {
  return fechaEnZona(new Date(f.creadoEn))
}

function claveDe(f: FilaConsumo, escala: Escala): string {
  const dia = diaDe(f)
  if (escala === 'hora') return formatoHora.format(new Date(f.creadoEn)).padStart(2, '0')
  if (escala === 'dia') return dia
  if (escala === 'semana') return lunesDe(dia)
  return dia.slice(0, 7)
}

/** Las filas cuyo día (en Chile) cae dentro del período. */
export function enPeriodo(filas: FilaConsumo[], p: Periodo): FilaConsumo[] {
  return filas.filter((f) => {
    const d = diaDe(f)
    return d >= p.desde && d <= p.hasta
  })
}

export function agrupar(filas: FilaConsumo[], p: Periodo): Barra[] {
  const barras = new Map<string, Barra>(cubetas(p).map((c) => [c.clave, { ...c, costoUsd: 0, pedidos: 0 }]))
  for (const f of enPeriodo(filas, p)) {
    const b = barras.get(claveDe(f, p.escala))
    if (!b) continue
    b.costoUsd = a8(b.costoUsd + f.costoUsd)
    b.pedidos++
  }
  return [...barras.values()]
}

export function resumen(filas: FilaConsumo[]): { pedidos: number; costoUsd: number; costoMedioUsd: number | null } {
  const costoUsd = a8(filas.reduce((s, f) => s + f.costoUsd, 0))
  return { pedidos: filas.length, costoUsd, costoMedioUsd: filas.length ? a8(costoUsd / filas.length) : null }
}

export function porPersona(filas: FilaConsumo[]): { perfilId: string | null; pedidos: number; costoUsd: number }[] {
  const m = new Map<string | null, { perfilId: string | null; pedidos: number; costoUsd: number }>()
  for (const f of filas) {
    const p = m.get(f.perfilId) ?? { perfilId: f.perfilId, pedidos: 0, costoUsd: 0 }
    p.pedidos++
    p.costoUsd = a8(p.costoUsd + f.costoUsd)
    m.set(f.perfilId, p)
  }
  return [...m.values()].sort((x, y) => y.costoUsd - x.costoUsd || y.pedidos - x.pedidos)
}

/** Hoy · Esta semana (desde el lunes) · Este mes, en US$. */
export function totales(filas: FilaConsumo[], hoy: string): { hoy: number; semana: number; mes: number } {
  const lunes = lunesDe(hoy)
  const mes = hoy.slice(0, 7)
  let [h, s, m] = [0, 0, 0]
  for (const f of filas) {
    const d = diaDe(f)
    if (d > hoy) continue
    if (d === hoy) h += f.costoUsd
    if (d >= lunes) s += f.costoUsd
    if (d.slice(0, 7) === mes) m += f.costoUsd
  }
  return { hoy: a8(h), semana: a8(s), mes: a8(m) }
}

/** El ritmo de este mes (gasto ÷ días corridos, hoy incluido) y a dónde llega el 31. */
export function ritmoDelMes(
  gastoMes: number,
  hoy: string
): { diario: number; proyeccionFinDeMes: number; diaDelMes: number; diasDelMes: number } {
  const diaDelMes = Number(hoy.slice(8, 10))
  const diasDelMes = diasDelMesDe(hoy)
  const diario = gastoMes / diaDelMes
  return { diario, proyeccionFinDeMes: diario * diasDelMes, diaDelMes, diasDelMes }
}

/** El ritmo de esta semana (gasto ÷ días corridos desde el lunes, hoy incluido) y a dónde llega el domingo. */
export function ritmoDeLaSemana(
  gastoSemana: number,
  hoy: string
): { diario: number; proyeccionFinDeSemana: number; diaDeLaSemana: number } {
  const diaDeLaSemana = diasEntre(lunesDe(hoy), hoy) + 1
  const diario = gastoSemana / diaDeLaSemana
  return { diario, proyeccionFinDeSemana: diario * 7, diaDeLaSemana }
}

/** Para cuántos días enteros alcanza el saldo al ritmo dado; sin ritmo o sin saldo, null. */
export function diasDeSaldo(saldo: number | null, ritmoDiario: number): number | null {
  if (saldo === null || !Number.isFinite(saldo)) return null
  if (!(ritmoDiario > 0)) return null
  return Math.max(0, Math.floor(saldo / ritmoDiario))
}

export type NivelTope = 'normal' | 'aviso' | 'alcanzado'

/** En qué punto de un tope (el semanal, en el panel) va el gasto. Alcanzado = gasto ≥ tope, como en la base. */
export function estadoDelTope(
  gastoMes: number,
  topeUsd: number,
  avisoPorcentaje: number
): { porcentaje: number; nivel: NivelTope } {
  if (gastoMes >= topeUsd) {
    return { porcentaje: topeUsd > 0 ? Math.round((gastoMes / topeUsd) * 100) : 100, nivel: 'alcanzado' }
  }
  const porcentaje = Math.round((gastoMes / topeUsd) * 100)
  return { porcentaje, nivel: porcentaje >= avisoPorcentaje ? 'aviso' : 'normal' }
}

/**
 * El valor de la línea del tope para barras de esta escala, y cómo se llama.
 * El tope principal es semanal: la línea va en las barras por semana y, como
 * referencia, su séptima parte en las barras por día (o el tope diario, si lo
 * hay). Por mes solo con tope mensual; por hora no hay línea: no aclara nada.
 */
export function topePorCubeta(
  escala: Escala,
  ajustes: { topeSemanalUsd: number; topeMensualUsd: number | null; topeDiarioUsd: number | null }
): { valor: number; etiqueta: string } | null {
  if (escala === 'semana') return { valor: ajustes.topeSemanalUsd, etiqueta: 'Tope semanal' }
  if (escala === 'dia') {
    return ajustes.topeDiarioUsd !== null
      ? { valor: ajustes.topeDiarioUsd, etiqueta: 'Tope diario' }
      : { valor: ajustes.topeSemanalUsd / 7, etiqueta: 'Tope semanal ÷ 7' }
  }
  if (escala === 'mes' && ajustes.topeMensualUsd !== null) {
    return { valor: ajustes.topeMensualUsd, etiqueta: 'Tope mensual' }
  }
  return null
}

/** Lo que ve quien pide un widget cuando la base dice que no se puede gastar. */
export function mensajeDeBloqueo(motivo: string, hoy: string): string {
  if (motivo === 'tope_mensual') {
    const siguiente = MESES[Number(hoy.slice(5, 7)) % 12]
    return `La IA del coro llegó a su tope de este mes. Vuelve el 1 de ${siguiente}.`
  }
  if (motivo === 'tope_semanal') return 'La IA del coro llegó a su tope de esta semana. Vuelve el lunes.'
  if (motivo === 'tope_diario') return 'La IA del coro llegó a su tope de hoy. Vuelve mañana.'
  if (motivo === 'ia_apagada') return 'La IA está en pausa.'
  if (motivo === 'sin_sesion') return 'Tu sesión expiró. Vuelve a entrar.'
  return 'No pude armarlo ahora. Intenta en un rato.'
}

/** El cupo diario por persona, con el número del ajuste. */
export function mensajeDeCupo(n: number): string {
  if (n <= 0) return 'Por ahora no se pueden armar widgets con IA.'
  return `Ya armaste ${n} ${n === 1 ? 'widget' : 'widgets'} hoy. Mañana puedes seguir.`
}
