/**
 * El día litúrgico de una fecha — paso 4 del plan de mejora (2026-12-28).
 *
 * Motor PURO: sin base, sin red y sin reloj. Recibe un `AAAA-MM-DD` y devuelve
 * el tiempo litúrgico, el ciclo dominical (A/B/C), el nombre del día y su color.
 * Todo sale de la fecha de Pascua, que se calcula (cómputo gregoriano): no hay
 * una fuente externa que pueda caerse o cambiar de formato.
 *
 * Calendario de Chile: Epifanía, Ascensión y Corpus Christi se celebran el
 * domingo. Primera versión: las solemnidades grandes y la patrona (Virgen del
 * Carmen). Las fiestas y memorias de santos no están; un día sin solemnidad
 * dice el domingo o la semana en la que va.
 */

export type Tiempo = 'adviento' | 'navidad' | 'cuaresma' | 'triduo' | 'pascua' | 'ordinario'
export type Ciclo = 'A' | 'B' | 'C'
export type Color = 'morado' | 'rosa' | 'blanco' | 'rojo' | 'verde'

export type DiaLiturgico = {
  tiempo: Tiempo
  /** Ciclo de las lecturas del domingo del año litúrgico en curso. */
  ciclo: Ciclo
  /** «III Domingo de Adviento», «Pentecostés», «Semana XI del Tiempo Ordinario». */
  nombre: string
  color: Color
}

export const NOMBRE_DEL_TIEMPO: Record<Tiempo, string> = {
  adviento: 'Adviento',
  navidad: 'Navidad',
  cuaresma: 'Cuaresma',
  triduo: 'Triduo Pascual',
  pascua: 'Pascua',
  ordinario: 'Tiempo Ordinario',
}

const DIA = 86_400_000

/** Días desde la época, en UTC: la aritmética de fechas sin zonas ni horas. */
function dia(iso: string): number {
  const [a, m, d] = iso.split('-').map(Number)
  return Date.UTC(a, m - 1, d) / DIA
}

function iso(n: number): string {
  return new Date(n * DIA).toISOString().slice(0, 10)
}

function diaDe(anio: number, mes: number, d: number): number {
  return Date.UTC(anio, mes - 1, d) / DIA
}

/** 0 = domingo … 6 = sábado. */
function diaDeLaSemana(n: number): number {
  return new Date(n * DIA).getUTCDay()
}

function pascua(anio: number): number {
  // Algoritmo gregoriano anónimo (Meeus/Jones/Butcher).
  const a = anio % 19
  const b = Math.floor(anio / 100)
  const c = anio % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const diaDelMes = ((h + l - 7 * m + 114) % 31) + 1
  return diaDe(anio, mes, diaDelMes)
}

export function domingoDePascua(anio: number): string {
  return iso(pascua(anio))
}

/** I Domingo de Adviento: cuatro domingos antes de Navidad. */
function primerAdviento(anio: number): number {
  const navidad = diaDe(anio, 12, 25)
  const cuartoDomingo = navidad - (diaDeLaSemana(navidad) || 7)
  return cuartoDomingo - 21
}

/** Epifanía en Chile: el domingo entre el 2 y el 8 de enero. */
function epifania(anio: number): number {
  const dos = diaDe(anio, 1, 2)
  return dos + ((7 - diaDeLaSemana(dos)) % 7)
}

/** El domingo siguiente a Epifanía; si Epifanía cae el 7 o el 8, el lunes. */
function bautismo(anio: number): number {
  const e = epifania(anio)
  return e >= diaDe(anio, 1, 7) ? e + 1 : e + 7
}

const ROMANOS: [number, string][] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

function romano(n: number): string {
  let resto = n
  let salida = ''
  for (const [valor, letras] of ROMANOS) {
    while (resto >= valor) {
      salida += letras
      resto -= valor
    }
  }
  return salida
}

type Marco = {
  adviento: number
  navidad: number
  bautismo: number
  ceniza: number
  pascua: number
  pentecostes: number
}

function marcoDelAnio(anioCivil: number): Marco {
  const p = pascua(anioCivil)
  return {
    bautismo: bautismo(anioCivil),
    ceniza: p - 46,
    pascua: p,
    pentecostes: p + 49,
    adviento: primerAdviento(anioCivil),
    navidad: diaDe(anioCivil, 12, 25),
  }
}

/**
 * Las solemnidades de fecha fija que se toman en cuenta, con sus traslados:
 * la Inmaculada y San José no desplazan un domingo de Adviento o Cuaresma.
 */
function solemnidadFija(n: number, anio: number, m: Marco): { nombre: string; color: Color } | null {
  const fijas: { nombre: string; fecha: number; color: Color }[] = [
    { nombre: 'Santa María, Madre de Dios', fecha: diaDe(anio, 1, 1), color: 'blanco' },
    { nombre: 'Virgen del Carmen', fecha: diaDe(anio, 7, 16), color: 'blanco' },
    { nombre: 'Asunción de la Virgen', fecha: diaDe(anio, 8, 15), color: 'blanco' },
    { nombre: 'Todos los Santos', fecha: diaDe(anio, 11, 1), color: 'blanco' },
  ]

  // Inmaculada: si cae en domingo (siempre de Adviento), pasa al lunes.
  const ocho = diaDe(anio, 12, 8)
  fijas.push({ nombre: 'Inmaculada Concepción', fecha: diaDeLaSemana(ocho) === 0 ? ocho + 1 : ocho, color: 'blanco' })

  // San José: en Semana Santa se adelanta al sábado antes de Ramos; en un
  // domingo de Cuaresma pasa al lunes.
  let sanJose = diaDe(anio, 3, 19)
  const ramos = m.pascua - 7
  if (sanJose >= ramos && sanJose <= m.pascua + 7) sanJose = ramos - 1
  else if (diaDeLaSemana(sanJose) === 0 && sanJose >= m.ceniza) sanJose += 1
  fijas.push({ nombre: 'San José', fecha: sanJose, color: 'blanco' })

  // Las demás caen fuera de Adviento, Cuaresma y Pascua: en domingo, mandan.
  const hallada = fijas.find((f) => f.fecha === n)
  return hallada ? { nombre: hallada.nombre, color: hallada.color } : null
}

export function diaLiturgico(fecha: string): DiaLiturgico {
  const n = dia(fecha)
  const anio = Number(fecha.slice(0, 4))
  const m = marcoDelAnio(anio)
  const domingo = diaDeLaSemana(n) === 0

  // El año litúrgico que termina en el año civil `fin` usa el ciclo
  // fin % 3: 1 → A, 2 → B, 0 → C.
  const fin = n >= m.adviento ? anio + 1 : anio
  const ciclo = (['C', 'A', 'B'] as const)[fin % 3]

  const tiempo = tiempoDe(n, m)
  const fija = solemnidadFija(n, anio, m)
  const propio = nombreYColor(n, anio, m, tiempo, domingo)

  if (fija && !propio.movil) return { tiempo, ciclo, nombre: fija.nombre, color: fija.color }
  return { tiempo, ciclo, nombre: propio.nombre, color: propio.color }
}

function tiempoDe(n: number, m: Marco): Tiempo {
  if (n >= m.navidad) return 'navidad'
  if (n >= m.adviento) return 'adviento'
  if (n <= m.bautismo) return 'navidad'
  if (n < m.ceniza) return 'ordinario'
  if (n < m.pascua - 3) return 'cuaresma'
  if (n < m.pascua) return 'triduo'
  if (n <= m.pentecostes) return 'pascua'
  return 'ordinario'
}

/**
 * El nombre propio del día. `movil` marca las celebraciones que mandan sobre
 * una solemnidad fija ese mismo día (Triduo, Pascua, Pentecostés…).
 */
function nombreYColor(
  n: number,
  anio: number,
  m: Marco,
  tiempo: Tiempo,
  domingo: boolean
): { nombre: string; color: Color; movil: boolean } {
  const movil = (nombre: string, color: Color) => ({ nombre, color, movil: true })
  const comun = (nombre: string, color: Color) => ({ nombre, color, movil: false })

  switch (tiempo) {
    case 'adviento': {
      const semana = Math.floor((n - m.adviento) / 7) + 1
      if (domingo) return comun(`${romano(semana)} Domingo de Adviento`, semana === 3 ? 'rosa' : 'morado')
      return comun(`Semana ${romano(semana)} de Adviento`, 'morado')
    }
    case 'navidad': {
      const navidad = n >= m.navidad ? m.navidad : diaDe(anio - 1, 12, 25)
      if (n === navidad) return movil('Natividad del Señor', 'blanco')
      // Sagrada Familia: el domingo de la octava; si no hay, el 30.
      const domingoOctava = navidad + (7 - diaDeLaSemana(navidad))
      const familia = diaDeLaSemana(navidad) === 0 ? navidad + 5 : domingoOctava
      if (n === familia) return movil('Sagrada Familia', 'blanco')
      const anioEnero = n >= m.navidad ? anio + 1 : anio
      if (n === epifania(anioEnero)) return movil('Epifanía del Señor', 'blanco')
      if (n === bautismo(anioEnero)) return movil('Bautismo del Señor', 'blanco')
      if (n <= navidad + 7) return comun('Octava de Navidad', 'blanco')
      return comun(domingo ? 'Domingo de Navidad' : 'Tiempo de Navidad', 'blanco')
    }
    case 'cuaresma': {
      const ramos = m.pascua - 7
      if (n === m.ceniza) return movil('Miércoles de Ceniza', 'morado')
      if (n < m.ceniza + 4) return comun('Después de Ceniza', 'morado')
      if (n === ramos) return movil('Domingo de Ramos', 'rojo')
      if (n > ramos) return movil('Semana Santa', 'morado')
      const semana = Math.floor((n - (m.ceniza + 4)) / 7) + 1
      if (domingo) return comun(`${romano(semana)} Domingo de Cuaresma`, semana === 4 ? 'rosa' : 'morado')
      return comun(`Semana ${romano(semana)} de Cuaresma`, 'morado')
    }
    case 'triduo': {
      const nombres = ['Jueves Santo', 'Viernes Santo', 'Sábado Santo']
      const colores: Color[] = ['blanco', 'rojo', 'blanco']
      const i = n - (m.pascua - 3)
      return movil(nombres[i], colores[i])
    }
    case 'pascua': {
      if (n === m.pascua) return movil('Domingo de Resurrección', 'blanco')
      if (n === m.pentecostes) return movil('Pentecostés', 'rojo')
      if (n === m.pascua + 42) return movil('Ascensión del Señor', 'blanco')
      if (n < m.pascua + 7) return movil('Octava de Pascua', 'blanco')
      const semana = Math.floor((n - m.pascua) / 7) + 1
      if (domingo) return movil(`${romano(semana)} Domingo de Pascua`, 'blanco')
      return comun(`Semana ${romano(semana)} de Pascua`, 'blanco')
    }
    case 'ordinario': {
      if (n === m.pentecostes + 7) return movil('Santísima Trinidad', 'blanco')
      if (n === m.pentecostes + 14) return movil('Corpus Christi', 'blanco')
      if (n === m.pentecostes + 19) return movil('Sagrado Corazón de Jesús', 'blanco')
      if (n === m.adviento - 7) return movil('Jesucristo, Rey del Universo', 'blanco')
      let semana: number
      if (n < m.ceniza) {
        const domingoDelBautismo = m.bautismo - diaDeLaSemana(m.bautismo)
        semana = Math.floor((n - domingoDelBautismo) / 7) + 1
      } else {
        semana = 34 - Math.floor((m.adviento - 1 - n) / 7)
      }
      if (domingo) return comun(`${romano(semana)} Domingo del Tiempo Ordinario`, 'verde')
      return comun(`Semana ${romano(semana)} del Tiempo Ordinario`, 'verde')
    }
  }
}

/**
 * La línea que se muestra: el nombre del día, el tiempo si el nombre no lo
 * dice ya, y el ciclo. «Epifanía del Señor · Navidad · Ciclo B».
 */
export function resumenDelDia(d: DiaLiturgico): string {
  const tiempo = NOMBRE_DEL_TIEMPO[d.tiempo]
  const partes = [d.nombre]
  if (!d.nombre.includes(tiempo)) partes.push(tiempo)
  partes.push(`Ciclo ${d.ciclo}`)
  return partes.join(' · ')
}
