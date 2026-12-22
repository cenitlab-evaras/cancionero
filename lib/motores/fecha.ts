/**
 * Qué día es "hoy" para el coro — docs/PRD.md §17.1-octies.
 *
 * Función PURA: recibe el instante en vez de leer el reloj, para que el día
 * que decide el historial se pueda probar contra casos concretos y no dependa
 * de a qué hora corran los tests.
 *
 * Por qué existe este archivo: H13 dejó declarado que `hoyISO()` usaba la zona
 * del proceso, y que en un servidor en UTC —el contenedor de producción lo es—
 * entre las 20:00 y la medianoche en Chile el día se adelantaría. El motor de
 * historial siempre estuvo bien: recibe `hoy` por parámetro. Lo que faltaba era
 * que ese string se calculara en la zona del coro y no en la del servidor.
 *
 * Esto NO es una preferencia de formato: el motor compara fechas como strings
 * (`e.fecha <= hoy`) para decidir qué misa ya ocurrió. Un día de más convierte
 * una misa agendada en una misa cantada.
 */

/**
 * La zona del coro, explícita.
 *
 * Es una constante y no una variable de entorno a propósito: el producto es de
 * un coro chileno, y una zona mal configurada en el servidor fallaría en
 * silencio. El día que Cantoral sirva a un coro en otro huso, esto pasa a ser
 * un dato del coro (una columna en `coros`) y no una constante del código.
 */
export const ZONA_DEL_CORO = 'America/Santiago'

/**
 * El día de `instante` en `zona`, como `YYYY-MM-DD`.
 *
 * `sv-SE` porque su formato local ES el ISO, sin recortar strings a mano.
 */
export function fechaEnZona(instante: Date, zona: string = ZONA_DEL_CORO): string {
  return instante.toLocaleDateString('sv-SE', { timeZone: zona })
}

/** Un `YYYY-MM-DD` como día del calendario, sin hora ni zona que lo corra. */
function comoDiaUTC(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d))
}

/**
 * «domingo 18 de octubre»: la misa se nombra por su día, como en el coro.
 *
 * Se arma en UTC a propósito: la fecha guardada no tiene hora, y leerla en la
 * zona del proceso podía correrla un día hacia atrás.
 */
export function fechaLarga(iso: string): string {
  return comoDiaUTC(iso)
    .toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .replace(',', '')
}

/** «Hoy», «Mañana», «En 7 días» — o `null` si ya pasó. `hoy` entra por parámetro. */
export function cuantoFalta(iso: string, hoy: string): string | null {
  const dias = Math.round((comoDiaUTC(iso).getTime() - comoDiaUTC(hoy).getTime()) / 86_400_000)
  if (dias < 0) return null
  if (dias === 0) return 'Hoy'
  if (dias === 1) return 'Mañana'
  return `En ${dias} días`
}

/**
 * El día, el mes corto y el día de la semana corto de una fecha: la ficha de
 * fecha de la bandeja de Inicio (2026-11-25).
 *
 * Se arma en UTC, como `fechaLarga`: la fecha no tiene hora. El `es-CL` devuelve
 * el punto abreviativo («sáb.», «nov.»); se quita para que la ficha quede
 * limpia en dos o tres letras.
 */
export function partesDeFecha(iso: string): { dia: string; mes: string; semana: string } {
  const partes = new Intl.DateTimeFormat('es-CL', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).formatToParts(comoDiaUTC(iso))
  const de = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((p) => p.type === tipo)?.value ?? ''
  return {
    dia: de('day'),
    mes: de('month').replace('.', ''),
    semana: de('weekday').replace('.', ''),
  }
}

/**
 * El día `iso` corrido `dias` (negativo para atrás), como `YYYY-MM-DD`.
 *
 * Se mueve en UTC, igual que `fechaLarga`: la fecha no tiene hora, y sumar un
 * día sobre una fecha local a medianoche puede caer en el día equivocado por
 * el horario de verano. Vacío entra, vacío sale: no se inventa un día.
 */
export function moverDia(iso: string, dias: number): string {
  if (!iso) return ''
  const dia = comoDiaUTC(iso)
  dia.setUTCDate(dia.getUTCDate() + dias)
  return dia.toISOString().slice(0, 10)
}

/**
 * «hace 5 min», «hace 3 h», «hace 2 días»: cuánto lleva esperando algo (la
 * bandeja de solicitudes, 2026-12-20). `ahora` entra por parámetro; un instante
 * en el futuro (relojes desfasados) se lee como «hace un momento».
 */
export function haceCuanto(iso: string, ahora: Date): string {
  const minutos = Math.floor((ahora.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutos < 1) return 'hace un momento'
  if (minutos < 60) return `hace ${minutos} min`
  const horas = Math.floor(minutos / 60)
  if (horas < 24) return `hace ${horas} h`
  const dias = Math.floor(horas / 24)
  if (dias < 30) return dias === 1 ? 'hace 1 día' : `hace ${dias} días`
  const meses = Math.floor(dias / 30)
  return meses === 1 ? 'hace 1 mes' : `hace ${meses} meses`
}

/** Desfase en minutos de `zona` respecto de UTC en `instante` (−180 = UTC−03:00). */
function desfaseMin(instante: number, zona: string): number {
  const nombre =
    new Intl.DateTimeFormat('en-US', { timeZone: zona, timeZoneName: 'longOffset' })
      .formatToParts(new Date(instante))
      .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT'
  const m = /GMT(?:([+-])(\d{2}):(\d{2}))?$/.exec(nombre)
  if (!m || !m[1]) return 0
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]))
}

/**
 * El instante en que empezó el día de `ahora` en `zona` (su medianoche local).
 *
 * Lo usa el tope diario de comentarios, que el trigger de la base corta con
 * `date_trunc('day', now() at time zone 'America/Santiago') at time zone
 * 'America/Santiago'`: este cálculo tiene que coincidir con ese, incluido el
 * horario de verano (el desfase se mide en ese día; no se fija a mano).
 * Si la medianoche no existe ese día (el reloj salta de 00:00 a 01:00), se
 * toma el desfase de antes del salto, como hace Postgres.
 */
export function inicioDelDia(ahora: Date, zona: string = ZONA_DEL_CORO): Date {
  const [a, m, d] = fechaEnZona(ahora, zona).split('-').map(Number)
  const comoUTC = Date.UTC(a, m - 1, d)
  const DIA = 24 * 60 * 60 * 1000
  const antes = desfaseMin(comoUTC - DIA, zona)
  const despues = desfaseMin(comoUTC + DIA, zona)
  // Una medianoche local es válida si, al restarle el desfase, el instante
  // resultante tiene justamente ese desfase.
  for (const desfase of antes === despues ? [antes] : [antes, despues]) {
    const candidato = comoUTC - desfase * 60_000
    if (desfaseMin(candidato, zona) === desfase) return new Date(candidato)
  }
  return new Date(comoUTC - antes * 60_000)
}

/** Las partes de `instante` en `zona`, para armar un texto sin recortar strings a mano. */
function partesEnZona(
  instante: Date,
  opciones: Intl.DateTimeFormatOptions,
  zona: string
): (tipo: Intl.DateTimeFormatPartTypes) => string {
  const partes = new Intl.DateTimeFormat('es-CL', { ...opciones, timeZone: zona }).formatToParts(instante)
  return (tipo) => partes.find((p) => p.type === tipo)?.value.replace('.', '') ?? ''
}

/**
 * «Hoy 12:10», «Ayer 20:03», «18 dic» o «18 dic 2025»: cuándo se mandó un
 * comentario (2026-12-22). El día lo decide la zona del coro, no la del
 * servidor; la hora va en 24 h. `ahora` entra por parámetro. Un instante
 * ilegible devuelve vacío: no se inventa una fecha.
 */
export function cuandoFue(iso: string, ahora: Date, zona: string = ZONA_DEL_CORO): string {
  const instante = new Date(iso)
  if (Number.isNaN(instante.getTime())) return ''
  const dia = fechaEnZona(instante, zona)
  const hoy = fechaEnZona(ahora, zona)
  if (dia === hoy || dia === moverDia(hoy, -1)) {
    const de = partesEnZona(instante, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, zona)
    return `${dia === hoy ? 'Hoy' : 'Ayer'} ${de('hour')}:${de('minute')}`
  }
  const de = partesEnZona(instante, { day: 'numeric', month: 'short', year: 'numeric' }, zona)
  const fecha = `${de('day')} ${de('month')}`
  return dia.slice(0, 4) === hoy.slice(0, 4) ? fecha : `${fecha} ${de('year')}`
}

/**
 * «martes 22 dic 2026 · 12:10:43»: el instante exacto, en la zona del coro y en
 * 24 h (la bandeja de comentarios, 2026-12-22). Ilegible, vacío.
 */
export function momentoExacto(iso: string, zona: string = ZONA_DEL_CORO): string {
  const instante = new Date(iso)
  if (!iso || Number.isNaN(instante.getTime())) return ''
  const de = partesEnZona(
    instante,
    {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    },
    zona
  )
  return `${de('weekday')} ${de('day')} ${de('month')} ${de('year')} · ${de('hour')}:${de('minute')}:${de('second')}`
}
