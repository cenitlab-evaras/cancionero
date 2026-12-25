import { describe, expect, it } from 'vitest'
import { columnasPara } from './cifrado-ancho'
import {
  ANCHO_IMPRESION,
  SEPARACION_IMPRESION,
  TAMANO_IMPRESION,
  anchoDeColumna,
  columnasDelCifrado,
  columnasEnPantalla,
  esColumnas,
  resumenDeImpresion,
} from './hoja-lectura'

describe('anchoDeColumna', () => {
  it('en una columna es el ancho entero', () => {
    expect(anchoDeColumna(640, 1, 32)).toBe(640)
  })

  it('en dos columnas reparte el ancho menos la separación', () => {
    expect(anchoDeColumna(992, 2, 32)).toBe(480)
  })

  it('nunca da negativo, por angosto que sea el contenedor', () => {
    expect(anchoDeColumna(10, 2, 32)).toBe(0)
  })
})

describe('columnasDelCifrado', () => {
  it('en pantalla, con una columna, son las de cifrado-ancho al tamaño elegido', () => {
    expect(columnasDelCifrado({ ancho: 640, tamano: 22, columnas: 1, separacion: 32, imprimiendo: false })).toBe(
      columnasPara(22, 640),
    )
  })

  it('en pantalla, con dos columnas, cada verso entra en media pantalla', () => {
    expect(columnasDelCifrado({ ancho: 992, tamano: 22, columnas: 2, separacion: 32, imprimiendo: false })).toBe(
      columnasPara(22, 480),
    )
  })

  it('al imprimir manda la hoja, no la pantalla: el ancho y la letra de impresión', () => {
    const enTelefono = columnasDelCifrado({ ancho: 328, tamano: 28, columnas: 1, separacion: 32, imprimiendo: true })
    const enEscritorio = columnasDelCifrado({ ancho: 992, tamano: 18, columnas: 1, separacion: 32, imprimiendo: true })
    expect(enTelefono).toBe(columnasPara(TAMANO_IMPRESION, ANCHO_IMPRESION))
    expect(enEscritorio).toBe(enTelefono)
  })

  it('al imprimir en dos columnas, cada una es media hoja', () => {
    expect(columnasDelCifrado({ ancho: 992, tamano: 22, columnas: 2, separacion: 32, imprimiendo: true })).toBe(
      columnasPara(TAMANO_IMPRESION, anchoDeColumna(ANCHO_IMPRESION, 2, SEPARACION_IMPRESION)),
    )
  })

  it('un verso impreso en dos columnas sigue siendo legible (al menos 30 caracteres)', () => {
    expect(
      columnasDelCifrado({ ancho: 992, tamano: 22, columnas: 2, separacion: 32, imprimiendo: true }),
    ).toBeGreaterThanOrEqual(30)
  })
})

describe('resumenDeImpresion', () => {
  it('con acordes dice el tono que suena, la cejilla y si son básicos', () => {
    expect(
      resumenDeImpresion({
        autor: 'Kiko Argüello',
        tono: 'A',
        cejilla: 'Cejilla 2 · tocas G, suena A',
        basico: true,
        soloLetra: false,
      }),
    ).toBe('Kiko Argüello · Tono A · Cejilla 2 · tocas G, suena A · Acordes básicos')
  })

  it('sin autor ni cejilla, solo el tono', () => {
    expect(resumenDeImpresion({ autor: null, tono: 'E', cejilla: null, basico: false, soloLetra: false })).toBe(
      'Tono E',
    )
  })

  it('con «Letra» no hay acordes en la hoja: ni tono, ni cejilla, ni básico', () => {
    expect(
      resumenDeImpresion({
        autor: 'Anónimo',
        tono: 'A',
        cejilla: 'Cejilla 2',
        basico: true,
        soloLetra: true,
      }),
    ).toBe('Anónimo')
  })

  it('sin nada que decir, vacío', () => {
    expect(resumenDeImpresion({ autor: null, tono: null, cejilla: null, basico: false, soloLetra: false })).toBe('')
  })
})

describe('esColumnas', () => {
  it('solo 1 o 2', () => {
    expect(esColumnas(1)).toBe(true)
    expect(esColumnas(2)).toBe(true)
    for (const v of [0, 3, 1.5, '2', null, undefined]) expect(esColumnas(v)).toBe(false)
  })
})

describe('columnasEnPantalla', () => {
  it('dos columnas solo si la persona las eligió y la pantalla es ancha', () => {
    expect(columnasEnPantalla(2, true)).toBe(2)
    expect(columnasEnPantalla(2, false)).toBe(1)
    expect(columnasEnPantalla(1, true)).toBe(1)
  })
})
