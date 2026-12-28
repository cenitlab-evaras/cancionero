import { describe, expect, it } from 'vitest'
import { diaLiturgico, domingoDePascua, resumenDelDia } from './tiempo-liturgico.ts'

describe('domingoDePascua', () => {
  it.each([
    [2024, '2024-03-31'],
    [2025, '2025-04-20'],
    [2026, '2026-04-05'],
    [2027, '2027-03-28'],
    [2038, '2038-04-25'],
  ])('%i → %s', (anio, esperado) => {
    expect(domingoDePascua(anio)).toBe(esperado)
  })
})

describe('diaLiturgico: tiempos', () => {
  it.each([
    ['2026-11-29', 'adviento'],
    ['2026-12-24', 'adviento'],
    ['2026-12-25', 'navidad'],
    ['2026-12-28', 'navidad'],
    ['2027-01-10', 'navidad'], // Bautismo del Señor: cierra la Navidad
    ['2027-01-11', 'ordinario'],
    ['2026-02-17', 'ordinario'],
    ['2026-02-18', 'cuaresma'], // Ceniza
    ['2026-03-29', 'cuaresma'], // Ramos
    ['2026-04-01', 'cuaresma'], // Miércoles Santo
    ['2026-04-02', 'triduo'],
    ['2026-04-04', 'triduo'],
    ['2026-04-05', 'pascua'],
    ['2026-05-24', 'pascua'], // Pentecostés
    ['2026-05-25', 'ordinario'],
    ['2026-11-28', 'ordinario'],
  ])('%s → %s', (fecha, tiempo) => {
    expect(diaLiturgico(fecha).tiempo).toBe(tiempo)
  })
})

describe('diaLiturgico: ciclo dominical', () => {
  it('el año litúrgico empieza en Adviento', () => {
    expect(diaLiturgico('2026-11-28').ciclo).toBe('A')
    expect(diaLiturgico('2026-11-29').ciclo).toBe('B')
    expect(diaLiturgico('2027-06-13').ciclo).toBe('B')
    expect(diaLiturgico('2025-06-15').ciclo).toBe('C')
  })
})

describe('diaLiturgico: domingos con nombre', () => {
  it.each([
    ['2026-11-29', 'I Domingo de Adviento'],
    ['2026-12-13', 'III Domingo de Adviento'],
    ['2026-12-25', 'Natividad del Señor'],
    ['2026-12-27', 'Sagrada Familia'],
    ['2022-12-30', 'Sagrada Familia'], // Navidad en domingo: va al 30
    ['2027-01-01', 'Santa María, Madre de Dios'],
    ['2027-01-03', 'Epifanía del Señor'], // en Chile, el domingo entre el 2 y el 8
    ['2027-01-10', 'Bautismo del Señor'],
    ['2024-01-08', 'Bautismo del Señor'], // Epifanía el 7: Bautismo el lunes
    ['2027-01-17', 'II Domingo del Tiempo Ordinario'],
    ['2024-01-14', 'II Domingo del Tiempo Ordinario'],
    ['2026-02-15', 'VI Domingo del Tiempo Ordinario'],
    ['2026-02-18', 'Miércoles de Ceniza'],
    ['2026-02-22', 'I Domingo de Cuaresma'],
    ['2026-03-15', 'IV Domingo de Cuaresma'],
    ['2026-03-29', 'Domingo de Ramos'],
    ['2026-04-02', 'Jueves Santo'],
    ['2026-04-03', 'Viernes Santo'],
    ['2026-04-04', 'Sábado Santo'],
    ['2026-04-05', 'Domingo de Resurrección'],
    ['2026-04-12', 'II Domingo de Pascua'],
    ['2026-05-17', 'Ascensión del Señor'], // en Chile, el domingo
    ['2026-05-24', 'Pentecostés'],
    ['2026-05-31', 'Santísima Trinidad'],
    ['2026-06-07', 'Corpus Christi'], // en Chile, el domingo
    ['2026-06-12', 'Sagrado Corazón de Jesús'],
    ['2026-06-14', 'XI Domingo del Tiempo Ordinario'],
    ['2026-11-15', 'XXXIII Domingo del Tiempo Ordinario'],
    ['2026-11-22', 'Jesucristo, Rey del Universo'],
    ['2026-12-08', 'Inmaculada Concepción'],
    ['2026-08-15', 'Asunción de la Virgen'],
    ['2026-07-16', 'Virgen del Carmen'],
    ['2026-11-01', 'Todos los Santos'],
    ['2026-03-19', 'San José'],
  ])('%s → %s', (fecha, nombre) => {
    expect(diaLiturgico(fecha).nombre).toBe(nombre)
  })

  it('la Inmaculada que cae en domingo de Adviento pasa al lunes', () => {
    // 2024-12-08 fue domingo
    expect(diaLiturgico('2024-12-08').nombre).toBe('II Domingo de Adviento')
    expect(diaLiturgico('2024-12-09').nombre).toBe('Inmaculada Concepción')
  })

  it('San José en domingo de Cuaresma pasa al lunes', () => {
    // 2028-03-19 es domingo (III de Cuaresma)
    expect(diaLiturgico('2028-03-19').nombre).toBe('III Domingo de Cuaresma')
    expect(diaLiturgico('2028-03-20').nombre).toBe('San José')
  })

  it('un día de semana dice la semana en la que va', () => {
    expect(diaLiturgico('2026-06-16').nombre).toBe('Semana XI del Tiempo Ordinario')
    expect(diaLiturgico('2026-02-19').nombre).toBe('Después de Ceniza')
    expect(diaLiturgico('2026-03-31').nombre).toBe('Semana Santa')
    expect(diaLiturgico('2026-04-07').nombre).toBe('Octava de Pascua')
    expect(diaLiturgico('2026-12-28').nombre).toBe('Octava de Navidad')
    expect(diaLiturgico('2026-12-02').nombre).toBe('Semana I de Adviento')
  })
})

describe('diaLiturgico: color', () => {
  it.each([
    ['2026-12-13', 'rosa'],
    ['2026-03-15', 'rosa'],
    ['2026-12-06', 'morado'],
    ['2026-12-25', 'blanco'],
    ['2026-06-14', 'verde'],
    ['2026-05-24', 'rojo'],
    ['2026-03-29', 'rojo'],
    ['2026-04-03', 'rojo'],
    ['2026-04-05', 'blanco'],
    ['2026-08-15', 'blanco'],
  ])('%s → %s', (fecha, color) => {
    expect(diaLiturgico(fecha).color).toBe(color)
  })
})

describe('resumenDelDia', () => {
  it('no repite el tiempo cuando el nombre ya lo dice', () => {
    expect(resumenDelDia(diaLiturgico('2026-12-13'))).toBe('III Domingo de Adviento · Ciclo B')
    expect(resumenDelDia(diaLiturgico('2027-01-03'))).toBe('Epifanía del Señor · Navidad · Ciclo B')
    expect(resumenDelDia(diaLiturgico('2026-06-14'))).toBe('XI Domingo del Tiempo Ordinario · Ciclo A')
  })
})
