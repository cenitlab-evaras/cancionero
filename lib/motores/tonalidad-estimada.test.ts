import { describe, expect, test } from 'vitest'
import { tonalidadEstimada } from './tonalidad-estimada'

/**
 * La tonalidad que declara un canto importado cuando la fuente no la dice.
 *
 * Antes se tomaba el primer acorde tal cual, y un canto en Mi que arranca con
 * un La9 de color quedaba declarado «A9» (pasó con «Edificaré en Tu roca»,
 * 2026-12-27). Una tonalidad nunca lleva extensiones, y el primer acorde no
 * siempre es la tónica.
 */

describe('tonalidadEstimada', () => {
  test('un canto en Mi que empieza en La9 y termina en Si sale en Mi', () => {
    const edificare = [
      '[A9]Tras [Eadd9]la tormenta',
      '[B]no [C#m7]he resistido.',
      '[F#m7]He puesto [G#m7]mis cimientos [A9]en tierra débil,',
      '[E]Edificaré [B]en [A9]Tu roca,',
      '[E]pondré [A9]cimientos en [B]mi fe.',
      '[C#m7]en Ti [B]descanso, [A]Señor.',
      '[A9]¡Quiero ser firme [B]imagen de Tu ser!',
    ].join('\n')
    expect(tonalidadEstimada(edificare)).toBe('E')
  })

  test('el caso simple: empieza y termina en Sol', () => {
    expect(tonalidadEstimada('[G]Canten al [C]Señor\nun canto [D]nuevo [G]hoy')).toBe('G')
  })

  test('reconoce una tonalidad menor, con su dominante mayor', () => {
    expect(tonalidadEstimada('[Am]Señor, ten [Dm]piedad\nde [E7]nosotros, [Am]Señor')).toBe('Am')
  })

  test('nunca devuelve extensiones ni bajo', () => {
    expect(tonalidadEstimada('[A9]Uno [D/F#]dos [E7sus4]tres [A9]cuatro')).toBe('A')
    expect(tonalidadEstimada('[Cmaj7]Uno [F]dos [G7]tres [Cmaj7/E]cuatro')).toBe('C')
  })

  test('un canto que va y viene entre La y Do queda en La, donde empieza y vuelve', () => {
    // «Tu que habitas»: estribillo en La, estrofas que pasan por Do.
    const tuQueHabitas = [
      '[A]Tú, que habitas [E]al amparo del Altísimo',
      '[A]A la [E]sombra del Todopoderoso.',
      '[D]Dile al Señor: «Mi [Bm]amparo y mi refugio',
      '[B7]en ti, mi Dios, [E]yo pongo mi confianza»',
      '[C]El te [G]libra del lazo',
      '[Dm]del cazador [G]que busca destruirte',
      '[A]Pues a mí [E]se acogió, lo libraré',
      '[B7]y estaré con [E]él en la desgracia. [A]',
    ].join('\n')
    expect(tonalidadEstimada(tuQueHabitas)).toBe('A')
  })

  test('un canto que empieza en Do y modula a Sol queda en Do, la del comienzo', () => {
    // Como «Hoy es Tiempo de Santos»: la segunda parte se queda en Sol y
    // repite mucho Re, pero la tonalidad original es la del comienzo.
    const modula = [
      '[C]Hoy es [F]tiempo de [C]santos [G]hoy',
      '[C]tiempo de [F]darlo [G]todo [C]ya',
      '',
      '[G]Vamos [D]todos [G]juntos [D]ya',
      '[Em]Señor, [Bm]Señor, [C]vamos [D]ya',
      '[G]todos [D]juntos [G]hoy',
    ].join('\n')
    expect(tonalidadEstimada(modula)).toBe('C')
  })

  test('sin acordes no inventa una tonalidad', () => {
    expect(tonalidadEstimada('Solo letra, sin acordes')).toBeNull()
    expect(tonalidadEstimada('')).toBeNull()
  })

  test('acordes que no se reconocen no cuentan', () => {
    expect(tonalidadEstimada('[N.C.]Uno [D]dos [G]tres [D]cuatro')).toBe('D')
  })
})
