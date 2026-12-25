import { describe, expect, test } from 'vitest'
import {
  claveChordsDb,
  claveEnSostenidos,
  convertirPosicion,
  escribirCuerdas,
  leerCuerdas,
  sufijoChordsDb,
  ubicarEnChordsDb,
} from './chords-db'

/** Un catálogo de mentira con lo justo para probar la traducción. */
const hay = (entradas: string[]) => (clave: string, sufijo: string) =>
  entradas.includes(`${clave}|${sufijo}`)

describe('claves', () => {
  test('la raíz en sostenidos (lo que emite transponer) va a la clave de chords-db', () => {
    expect(claveChordsDb('D#')).toBe('Eb')
    expect(claveChordsDb('G#')).toBe('Ab')
    expect(claveChordsDb('A#')).toBe('Bb')
    expect(claveChordsDb('C#')).toBe('C#')
    expect(claveChordsDb('F#')).toBe('F#')
    expect(claveChordsDb('Db')).toBe('C#')
    expect(claveChordsDb('Bb')).toBe('Bb')
    expect(claveChordsDb('H')).toBeNull()
  })

  test('y de vuelta, en la grafía de la app', () => {
    expect(claveEnSostenidos('Eb')).toBe('D#')
    expect(claveEnSostenidos('Csharp')).toBe('C#')
    expect(claveEnSostenidos('C')).toBe('C')
  })
})

describe('sufijos del coro → chords-db', () => {
  test.each([
    ['', 'major'],
    ['m', 'minor'],
    ['7M', 'maj7'],
    ['maj7', 'maj7'],
    ['M7', 'maj7'],
    ['4', 'sus4'],
    ['sus', 'sus4'],
    ['sus4', 'sus4'],
    ['2', 'sus2'],
    ['sus2', 'sus2'],
    ['°', 'dim'],
    ['dim', 'dim'],
    ['°7', 'dim7'],
    ['dim7', 'dim7'],
    ['ø', 'm7b5'],
    ['m7(b5)', 'm7b5'],
    ['+', 'aug'],
    ['aug', 'aug'],
    ['7(9)', '9'],
    ['74', '7sus4'],
    ['7sus4', '7sus4'],
    // Los que se llaman igual pasan tal cual.
    ['7', '7'],
    ['m7', 'm7'],
    ['add9', 'add9'],
    ['9', '9'],
    ['6', '6'],
    ['m6', 'm6'],
    ['m9', 'm9'],
  ])('«%s» → %s', (coro, db) => {
    expect(sufijoChordsDb(coro)).toBe(db)
  })
})

describe('ubicarEnChordsDb', () => {
  const catalogo = hay([
    'D|major',
    'D|/F#',
    'A|m/G',
    'Eb|maj7',
    'C|/Eb',
    'C|/C#',
    'A|9',
    'D|69',
  ])

  test('acorde simple', () => {
    expect(ubicarEnChordsDb('D', catalogo)).toEqual({ clave: 'D', sufijo: 'major' })
    expect(ubicarEnChordsDb('D#7M', catalogo)).toEqual({ clave: 'Eb', sufijo: 'maj7' })
  })

  test('el bajo es parte del sufijo: D/F# → /F#, Am/G → m/G', () => {
    expect(ubicarEnChordsDb('D/F#', catalogo)).toEqual({ clave: 'D', sufijo: '/F#' })
    expect(ubicarEnChordsDb('Am/G', catalogo)).toEqual({ clave: 'A', sufijo: 'm/G' })
  })

  test('el bajo se busca en las dos grafías: C/D# encuentra /Eb, C/Db encuentra /C#', () => {
    expect(ubicarEnChordsDb('C/D#', catalogo)).toEqual({ clave: 'C', sufijo: '/Eb' })
    expect(ubicarEnChordsDb('C/Db', catalogo)).toEqual({ clave: 'C', sufijo: '/C#' })
  })

  test('6/9 no es un bajo', () => {
    expect(ubicarEnChordsDb('D6/9', catalogo)).toEqual({ clave: 'D', sufijo: '69' })
  })

  test('sin la combinación en el catálogo, null: no cae al acorde base', () => {
    expect(ubicarEnChordsDb('A9/C#', catalogo)).toBeNull()
    expect(ubicarEnChordsDb('D/H', catalogo)).toBeNull()
    expect(ubicarEnChordsDb('H9', catalogo)).toBeNull()
    expect(ubicarEnChordsDb('', catalogo)).toBeNull()
  })
})

describe('notación de cuerdas', () => {
  test('un carácter por cuerda mientras todo quepa en un dígito', () => {
    expect(escribirCuerdas([null, 3, 2, 0, 1, 0])).toBe('x32010')
    expect(leerCuerdas('x32010')).toEqual([null, 3, 2, 0, 1, 0])
  })

  test('con un traste de dos cifras, separadas por guiones (ida y vuelta)', () => {
    const t = [8, 10, 10, 9, 8, 8]
    expect(escribirCuerdas(t)).toBe('8-10-10-9-8-8')
    expect(leerCuerdas('8-10-10-9-8-8')).toEqual(t)
    expect(leerCuerdas(escribirCuerdas([null, 0, 7, 7, 10, 9]))).toEqual([null, 0, 7, 7, 10, 9])
  })
})

describe('convertirPosicion', () => {
  test('C abierto: igual que el catálogo propio', () => {
    expect(
      convertirPosicion({ frets: [-1, 3, 2, 0, 1, 0], baseFret: 1, barres: [] })
    ).toEqual({ cuerdas: 'x32010' })
  })

  test('los trastes relativos a baseFret pasan a absolutos, con su cejilla', () => {
    // C en forma de la, cejilla en el 3: x35553.
    expect(
      convertirPosicion({ frets: [-1, 1, 3, 3, 3, 1], baseFret: 3, barres: [1], capo: true })
    ).toEqual({ cuerdas: 'x35553', cejilla: { traste: 3, desde: 1, hasta: 5 } })
  })

  test('una «cejilla» sobre cuerdas mudas no se dibuja: es un pulgar', () => {
    // D/F# 2xx232 en chords-db trae barres: [2], pero la 5ª y la 4ª van mudas.
    const d = convertirPosicion({ frets: [2, -1, -1, 2, 3, 2], baseFret: 1, barres: [2] })
    expect(d.cuerdas).toBe('2xx232')
    // Queda el tramo tocable: de la 3ª a la 1ª.
    expect(d.cejilla).toEqual({ traste: 2, desde: 3, hasta: 5 })
  })

  test('con una sola cuerda en el traste no hay cejilla', () => {
    const d = convertirPosicion({ frets: [3, 1, 0, 2, 3, 3], baseFret: 1, barres: [1] })
    expect(d.cejilla).toBeUndefined()
  })

  test('con dos cejillas va la más grave', () => {
    const d = convertirPosicion({ frets: [-1, 1, 1, 3, 3, 3], baseFret: 1, barres: [3, 1] })
    expect(d.cejilla).toEqual({ traste: 1, desde: 1, hasta: 2 })
  })
})
