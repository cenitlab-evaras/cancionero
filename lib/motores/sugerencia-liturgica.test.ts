import { describe, expect, it } from 'vitest'
import { capituloDe, ocasionesDelDia, porQueCalza } from './sugerencia-liturgica.ts'
import { diaLiturgico } from './tiempo-liturgico.ts'

const vacio = { tiempos: [], ocasiones: [], citas: [] }

describe('capituloDe', () => {
  it.each([
    ['Jn 6,68', ['juan 6']],
    ['Lc 2,1-7', ['lucas 2']],
    ['1 Jn 4,8', ['1 juan 4']],
    ['1 Re 19,1', ['1 reyes 19']],
    ['1 P 2,9', ['1 pedro 2']],
    ['1 Tes 5,16', ['1 tesalonicenses 5']],
    ['Sal 23(22)', ['salmos 23', 'salmos 22']],
    ['Isaías 55, 1-11', ['isaias 55']],
    ['Juan 6, 51-58', ['juan 6']],
    ['1 Corintios 10, 16-17', ['1 corintios 10']],
    ['Primera carta de san Juan 4, 7-10', []], // forma larga: no se adivina
    ['himno de Vísperas', []],
  ])('%s', (cita, esperado) => {
    expect(capituloDe(cita)).toEqual(esperado)
  })

  it('el salmo de la misa viene solo con el número', () => {
    expect(capituloDe('144, 8-9', 'salmo')).toEqual(['salmos 144'])
  })
})

describe('ocasionesDelDia', () => {
  it.each([
    ['2026-07-16', ['mariano']],
    ['2026-08-15', ['mariano']],
    ['2026-12-08', ['mariano']],
    ['2027-01-01', ['mariano']],
    ['2026-06-07', ['eucaristia']],
    ['2026-04-02', ['eucaristia']],
    ['2026-05-31', ['trinidad']],
    ['2026-06-12', ['sagrado_corazon']],
    ['2026-11-22', ['cristo_rey']],
    ['2026-03-19', ['san_jose']],
    ['2026-11-01', ['santos']],
    ['2026-06-14', []],
  ])('%s', (fecha, esperado) => {
    expect(ocasionesDelDia(diaLiturgico(fecha))).toEqual(esperado)
  })
})

describe('porQueCalza', () => {
  const cuaresma = diaLiturgico('2026-03-08') // III Domingo de Cuaresma, ciclo A
  const lecturas = [
    { tipo: 'primera' as const, referencia: 'Éxodo 17, 3-7' },
    { tipo: 'salmo' as const, referencia: '94, 1-2. 6-9' },
    { tipo: 'segunda' as const, referencia: 'Romanos 5, 1-2. 5-8' },
    { tipo: 'evangelio' as const, referencia: 'Juan 4, 5-42' },
  ]

  it('un canto sin datos no calza', () => {
    expect(porQueCalza(vacio, cuaresma, lecturas)).toBeNull()
  })

  it('la cita de las lecturas manda: es lo más propio del domingo', () => {
    const donDeDios = { tiempos: ['cuaresma'], ocasiones: [], citas: ['Jn 4,5-42'] }
    expect(porQueCalza(donDeDios, cuaresma, lecturas)).toBe('Jn 4,5-42')
  })

  it('el salmo calza con cualquiera de sus dos numeraciones', () => {
    const salmo = { tiempos: [], ocasiones: [], citas: ['Sal 95(94)'] }
    expect(porQueCalza(salmo, cuaresma, lecturas)).toBe('Sal 95(94)')
  })

  it('sin cita que coincida, el tiempo', () => {
    const canto = { tiempos: ['cuaresma', 'pascua'], ocasiones: [], citas: ['Lc 15,11-32'] }
    expect(porQueCalza(canto, cuaresma, lecturas)).toBe('Cuaresma')
    expect(porQueCalza(canto, cuaresma, [])).toBe('Cuaresma')
  })

  it('la ocasión del día va antes que el tiempo', () => {
    const carmen = diaLiturgico('2026-07-16')
    expect(porQueCalza({ tiempos: [], ocasiones: ['mariano'], citas: [] }, carmen, [])).toBe('Mariano')
    const corpus = diaLiturgico('2026-06-07')
    expect(porQueCalza({ tiempos: ['pascua'], ocasiones: ['eucaristia'], citas: [] }, corpus, [])).toBe('Eucaristía')
  })

  it('un canto de otro tiempo no calza', () => {
    expect(porQueCalza({ tiempos: ['adviento'], ocasiones: ['mariano'], citas: [] }, cuaresma, lecturas)).toBeNull()
  })

  it('en el Triduo calzan solo los del Triduo, no los de Cuaresma', () => {
    const viernes = diaLiturgico('2026-04-03')
    expect(porQueCalza({ tiempos: ['cuaresma'], ocasiones: [], citas: [] }, viernes, [])).toBeNull()
    expect(porQueCalza({ tiempos: ['triduo'], ocasiones: [], citas: [] }, viernes, [])).toBe('Triduo Pascual')
  })
})
