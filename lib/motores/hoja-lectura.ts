import { columnasPara } from './cifrado-ancho'

/**
 * La hoja en que se lee el cifrado: en pantalla (una o dos columnas) y en papel
 * (docs/superpowers/specs/2026-12-25-lectura-acordesweb-design.md §3 y §4).
 *
 * Motor puro: sin DOM ni React. El componente mide el contenedor y sabe si se
 * está imprimiendo; esto decide cuántos caracteres entran por verso y qué se
 * escribe arriba de la hoja impresa.
 */

/** Una o dos columnas. Dos solo en pantallas anchas (≥ 1024 px). */
export type Columnas = 1 | 2

/** ¿Es una cantidad de columnas que existe? (lo que se guarda en `preferencias_perfil.columnas`) */
export function esColumnas(valor: unknown): valor is Columnas {
  return valor === 1 || valor === 2
}

/**
 * La media consulta desde la que se ofrecen las dos columnas: el `lg` de
 * Tailwind, el mismo corte que usan las clases `lg:columns-2` del cifrado.
 */
export const CONSULTA_PANTALLA_ANCHA = '(min-width: 1024px)'

/** La separación entre las dos columnas en pantalla, en px (`lg:gap-x-8`). */
export const SEPARACION_PANTALLA = 32

/**
 * Las columnas que se ven: dos solo si la persona las eligió y la pantalla es
 * ancha. En el teléfono, la misma preferencia guardada se lee en una columna
 * (y el avance automático vuelve a estar disponible).
 */
export function columnasEnPantalla(elegidas: Columnas, pantallaAncha: boolean): Columnas {
  return elegidas === 2 && pantallaAncha ? 2 : 1
}

/**
 * La letra del cifrado en papel, en px CSS (≈ 11 pt). En la hoja impresa no
 * manda el tamaño de la pantalla: un «Grande» de 28 px pensado para leer de
 * pie a un metro gastaría tres hojas. `globals.css` repite este número en su
 * regla `@media print` de `.cifrado`: si cambia acá, cambia allá.
 */
export const TAMANO_IMPRESION = 15

/**
 * El ancho útil de la hoja, en px CSS: A4 (794 px) menos los márgenes de 14 mm
 * de `@page`. Carta es un poco más ancha, así que A4 es el caso que manda.
 */
export const ANCHO_IMPRESION = 680

/** La separación entre las dos columnas de la hoja impresa, en px. */
export const SEPARACION_IMPRESION = 24

/** El ancho de cada columna: el total menos la separación, repartido. Nunca negativo. */
export function anchoDeColumna(ancho: number, columnas: Columnas, separacion: number): number {
  if (columnas === 1) return Math.max(0, ancho)
  return Math.max(0, (ancho - separacion) / 2)
}

/**
 * Cuántos caracteres entran por verso. En pantalla, el ancho medido (o media
 * pantalla en dos columnas) al tamaño elegido; al imprimir, la hoja y su letra,
 * sea cual sea la pantalla desde la que se imprime.
 */
export function columnasDelCifrado(p: {
  ancho: number
  tamano: number
  columnas: Columnas
  separacion: number
  imprimiendo: boolean
}): number {
  if (p.imprimiendo) {
    return columnasPara(TAMANO_IMPRESION, anchoDeColumna(ANCHO_IMPRESION, p.columnas, SEPARACION_IMPRESION))
  }
  return columnasPara(p.tamano, anchoDeColumna(p.ancho, p.columnas, p.separacion))
}

/**
 * La línea bajo el título de la hoja impresa: «Autor · Tono A · Cejilla 2 ·
 * tocas G, suena A · Acordes básicos». Imprime lo que se ve: con «Letra» no
 * hay acordes en la hoja, así que tampoco tono, cejilla ni básico. La cejilla
 * entra ya armada por `textoCejilla`; el tono, ya nombrado.
 */
export function resumenDeImpresion(p: {
  autor: string | null
  tono: string | null
  cejilla: string | null
  basico: boolean
  soloLetra: boolean
}): string {
  const partes: string[] = []
  if (p.autor) partes.push(p.autor)
  if (!p.soloLetra) {
    if (p.tono) partes.push(`Tono ${p.tono}`)
    if (p.cejilla) partes.push(p.cejilla)
    if (p.basico) partes.push('Acordes básicos')
  }
  return partes.join(' · ')
}
