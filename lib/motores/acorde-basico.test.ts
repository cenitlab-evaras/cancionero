import { describe, expect, test } from 'vitest'
import { acordeBasico, basico } from './acorde-basico'
import { transponer } from './transponer'

/**
 * Acordes básicos · docs/superpowers/specs/2026-12-25-acordes-basicos-design.md
 *
 * Invariantes: idempotente, respeta el tono (la raíz no cambia), no toca lo que
 * no es acorde ni la letra fuera de corchetes.
 */
const TABLA: [string, string][] = [
  ['C7M', 'C'],
  ['Cmaj7', 'C'],
  ['Gsus4', 'G'],
  ['Asus2', 'A'],
  ['Dadd9', 'D'],
  ['Em9', 'Em'],
  ['A6', 'A'],
  ['D/F#', 'D'],
  ['C/G', 'C'],
  ['G7', 'G7'],
  ['Am7', 'Am7'],
  ['E7', 'E7'],
  ['Bdim', 'Bm'],
  ['B°', 'Bm'],
  ['F#m7b5', 'F#m'],
  ['Bø', 'Bm'],
  ['Caug', 'C'],
  ['C+', 'C'],
  ['Bbmaj7', 'Bb'],
  ['C#sus4/G#', 'C#'],
  ['Am', 'Am'],
  ['N.C.', 'N.C.'],
  ['x', 'x'],
  ['', ''],
]

describe('acordeBasico', () => {
  test.each(TABLA)('%s → %s', (acorde, esperado) => {
    expect(acordeBasico(acorde)).toBe(esperado)
  })

  test.each(TABLA)('es idempotente con %s', (acorde) => {
    const una = acordeBasico(acorde)
    expect(acordeBasico(una)).toBe(una)
  })

  test('más casos del mundo real', () => {
    expect(acordeBasico('Am7/G')).toBe('Am7')
    expect(acordeBasico('G7/B')).toBe('G7')
    expect(acordeBasico('Em11')).toBe('Em')
    expect(acordeBasico('A13')).toBe('A')
    expect(acordeBasico('Cmaj9')).toBe('C')
    expect(acordeBasico('Am(maj7)')).toBe('Am')
    expect(acordeBasico('Bm7b5')).toBe('Bm')
    expect(acordeBasico('Bdim7')).toBe('Bm')
    expect(acordeBasico('Ebm6')).toBe('Ebm')
    expect(acordeBasico('Csus')).toBe('C')
    expect(acordeBasico('D2')).toBe('D')
    expect(acordeBasico('Cmin')).toBe('Cm')
  })

  test('respeta la raíz (el tono no cambia)', () => {
    for (const [acorde] of TABLA) {
      const raiz = /^[A-G](?:#|b)?/.exec(acorde)?.[0]
      if (raiz) expect(acordeBasico(acorde).startsWith(raiz)).toBe(true)
    }
  })
})

describe('basico', () => {
  test('simplifica todo lo que está entre corchetes', () => {
    expect(basico('[C7M]Hola [D/F#]mundo')).toBe('[C]Hola [D]mundo')
  })

  test('la letra fuera de corchetes no cambia', () => {
    const letra = 'Cmaj7 Gsus4 D/F# sin corchetes {title: Am7 en Bdim}'
    expect(basico(letra)).toBe(letra)
  })

  test('los acordes dentro de un comentario también se simplifican', () => {
    expect(basico('{comment: Intro [Cmaj7] [Gsus4]}')).toBe('{comment: Intro [C] [G]}')
  })

  test('es idempotente sobre un cifrado entero', () => {
    const cifrado = `[E]Abre tu [F#m7]jardín, [G#m7b5]traigo
una [A/B]nueva [B7sus4]noticia [B7]`
    expect(basico(basico(cifrado))).toBe(basico(cifrado))
  })

  test('compone con transponer: transponer → básico', () => {
    expect(basico(transponer('[C7M] [D/F#] [G7]', 2))).toBe('[D] [E] [A7]')
  })
})
