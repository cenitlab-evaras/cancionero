import { describe, expect, test } from 'vitest'
import {
  compararVersiones,
  detectarTono,
  normalizarLetra,
  prepararPegado,
} from './comparar-versiones'

/**
 * «Comparar con otra versión» (2026-12-25 ·
 * docs/superpowers/specs/2026-12-25-comparar-version-design.md).
 *
 * Lo que este motor tiene que garantizar:
 *
 *  1. **Comparar en el MISMO tono.** La otra versión casi nunca está en el tono
 *     del coro; si se comparara tal cual, todos los acordes saldrían distintos y
 *     la pantalla no diría nada.
 *  2. **Alinear por LETRA, no por número de línea.** Una estrofa de más arriba
 *     no puede marcar todo el resto como cambiado.
 *  3. **Decir qué cambia en una línea**: «3 acordes distintos · 1 estrofa más en
 *     la otra», que es lo que el admin vino a mirar.
 *  4. **El pegado entra como venga**: acordes sobre letra, ChordPro o latina.
 *
 * Las letras son INVENTADAS: el repo es público y los cantos tienen dueño.
 */

/** Nuestra versión, en G. */
const NUESTRA = [
  '[G]Luz del ca[D]mino que [Em]llega',
  '[C]canta la [G]tarde se[D]rena',
  '',
  '[G]Agua del [C]río que [G]corre',
  '[Em]lleva mi [C]voz hasta [D]ti',
  '',
  '[C]Ven, que la [G]mesa está [D]puesta',
  '[C]ven, que el [D]pan ya se [G]da',
].join('\n')

/** La misma, transpuesta entera a D (+7 desde G), sin un solo cambio. */
const MISMA_EN_D = [
  '[D]Luz del ca[A]mino que [Bm]llega',
  '[G]canta la [D]tarde se[A]rena',
  '',
  '[D]Agua del [G]río que [D]corre',
  '[Bm]lleva mi [G]voz hasta [A]ti',
  '',
  '[G]Ven, que la [D]mesa está [A]puesta',
  '[G]ven, que el [A]pan ya se [D]da',
].join('\n')

describe('normalizarLetra', () => {
  test('sin tildes, sin mayúsculas, sin signos y con los espacios en orden', () => {
    expect(normalizarLetra('¡Ven,  Señor! Está   aquí…')).toBe('ven señor esta aqui')
  })

  test('las anotaciones de repetición no son letra', () => {
    expect(normalizarLetra('Aleluya, aleluya (x2)')).toBe('aleluya aleluya')
    expect(normalizarLetra('Aleluya (bis)')).toBe('aleluya')
  })
})

describe('detectarTono', () => {
  test('un canto en G con sus acordes del tono da G', () => {
    expect(detectarTono(NUESTRA)).toBe('G')
  })

  test('el relativo menor gana cuando empieza y termina en él', () => {
    expect(detectarTono('[Em]Noche [C]larga de [D]espera\n[Am]calla la [B7]voz y [Em]sueña')).toBe('Em')
  })

  test('sin acordes no hay tono que decir', () => {
    expect(detectarTono('Solo la letra\nsin acordes')).toBeNull()
  })
})

describe('prepararPegado', () => {
  test('acordes sobre letra en notación latina llegan como ChordPro americano', () => {
    const pegado = ['SOL       RE', 'Luz del camino'].join('\n')
    expect(prepararPegado(pegado)).toBe('[G]Luz del ca[D]mino')
  })

  test('los encabezados de sección entre corchetes no traban la conversión', () => {
    // Sin esto, el «[Coro]» haría creer que el texto ya es ChordPro y los
    // acordes sobre la letra quedarían como líneas sueltas.
    const pegado = ['[Coro]', 'G         D', 'Luz del camino'].join('\n')
    expect(prepararPegado(pegado)).toBe('\n[G]Luz del ca[D]mino')
  })

  test('«Intro: G D» deja los acordes y quita la etiqueta; «Coro:» solo separa', () => {
    expect(prepararPegado('Intro: G D\n\nCoro:\nG\nLuz')).toBe('[G] [D]\n\n\n[G]Luz')
  })
})

describe('compararVersiones', () => {
  test('la misma versión, sin diferencias', () => {
    const c = compararVersiones({ nuestra: NUESTRA, otra: NUESTRA })
    expect(c.filas.every((f) => f.tipo === 'igual')).toBe(true)
    expect(c.semitonos).toBe(0)
    expect(c.resumen).toBe('Iguales: mismos acordes y misma letra')
  })

  test('la otra en otro tono se compara en el NUESTRO: transpuesta entera no tiene diferencias', () => {
    const c = compararVersiones({ nuestra: NUESTRA, otra: MISMA_EN_D })
    expect(c.tonoNuestra).toBe('G')
    expect(c.tonoOtra).toBe('D')
    expect(c.semitonos).toBe(5) // D + 5 = G
    expect(c.conteo.acordesDistintos).toBe(0)
    expect(c.resumen).toBe('Iguales: mismos acordes y misma letra')
    // Lo que se muestra de la otra ya está en nuestro tono.
    expect(c.filas[0]!.otra!.acordes).toEqual(['G', 'D', 'Em'])
  })

  test('el tono declarado del canto manda sobre el detectado', () => {
    const c = compararVersiones({ nuestra: NUESTRA, otra: MISMA_EN_D, tonoNuestra: 'G' })
    expect(c.tonoNuestra).toBe('G')
  })

  test('el caso completo: un acorde, una palabra y una estrofa de más, pegado sobre la letra', () => {
    // En D, como acordes sobre letra, con encabezados: el pegado de verdad.
    const otra = [
      'Tono: D',
      '',
      'D         A          Bm',
      'Luz del camino que llega',
      'G        D       E', // E en D es A en G; nosotros tocamos D
      'canta la tarde serena',
      '',
      'D        G          D',
      'Agua del río que corre',
      'Bm        G          A',
      'lleva mi canto hasta ti', // «voz» → «canto»
      '',
      'Coro:',
      'G          D           A',
      'Ven, que la mesa está puesta',
      'G           A         D',
      'ven, que el pan ya se da',
      '',
      'D          A',
      'Brilla la noche en la sierra', // la estrofa que no tenemos
      'G             A',
      'cae la lluvia sin prisa',
    ].join('\n')

    const c = compararVersiones({ nuestra: NUESTRA, otra })

    expect(c.tonoOtra).toBe('D')
    expect(c.conteo).toEqual({
      acordesDistintos: 1,
      versosConAcordesDistintos: 1,
      cambiosDeLetra: 1,
      estrofasMasEnLaOtra: 1,
      estrofasMenosEnLaOtra: 0,
      versosMasEnLaOtra: 0,
      versosMenosEnLaOtra: 0,
    })
    expect(c.resumen).toBe('1 acorde distinto · 1 cambio de letra · 1 estrofa más en la otra')

    const conAcorde = c.filas.find((f) => f.tipo === 'acordes')!
    expect(conAcorde.nuestra!.letra).toBe('canta la tarde serena')
    // El acorde que cambia viene marcado en los dos lados; los demás no.
    expect(conAcorde.nuestra!.partes.filter((p) => p.distinto).map((p) => p.acorde)).toEqual(['D'])
    expect(conAcorde.otra!.partes.filter((p) => p.distinto).map((p) => p.acorde)).toEqual(['A'])

    const conLetra = c.filas.find((f) => f.tipo === 'letra')!
    expect(conLetra.nuestra!.letra).toBe('lleva mi voz hasta ti')
    expect(conLetra.otra!.letra).toBe('lleva mi canto hasta ti')

    // «Tono: D» y «Coro:» no son versos de la otra.
    expect(c.filas.filter((f) => f.tipo === 'solo_otra').map((f) => f.otra!.letra)).toEqual([
      'Brilla la noche en la sierra',
      'cae la lluvia sin prisa',
    ])
  })

  test('una estrofa de más ARRIBA no desalinea el resto', () => {
    const otra = ['[G]Primero esto que no [D]estaba', '[C]y otra línea [G]nueva', '', NUESTRA].join('\n')
    const c = compararVersiones({ nuestra: NUESTRA, otra })
    expect(c.filas.slice(0, 2).map((f) => f.tipo)).toEqual(['solo_otra', 'solo_otra'])
    expect(c.filas.slice(2).every((f) => f.tipo === 'igual')).toBe(true)
    expect(c.resumen).toBe('1 estrofa más en la otra')
  })

  test('un verso que la otra no tiene se cuenta como verso, no como estrofa', () => {
    const otra = NUESTRA.split('\n')
      .filter((l) => !l.startsWith('[Em]lleva'))
      .join('\n')
    const c = compararVersiones({ nuestra: NUESTRA, otra })
    const sola = c.filas.filter((f) => f.tipo === 'solo_nuestra')
    expect(sola.map((f) => f.nuestra!.letra)).toEqual(['lleva mi voz hasta ti'])
    expect(c.resumen).toBe('1 verso menos en la otra')
  })

  test('una estrofa entera que la otra no tiene', () => {
    const otra = NUESTRA.split('\n\n').filter((_, i) => i !== 1).join('\n\n')
    const c = compararVersiones({ nuestra: NUESTRA, otra })
    expect(c.conteo.estrofasMenosEnLaOtra).toBe(1)
    expect(c.resumen).toBe('1 estrofa menos en la otra')
  })

  test('escribir distinto el mismo acorde no es una diferencia (Bb = A#, F7M = Fmaj7)', () => {
    const nuestra = '[Bb]Uno dos [F7M]tres'
    const otra = '[A#]Uno dos [Fmaj7]tres'
    const c = compararVersiones({ nuestra, otra })
    expect(c.conteo.acordesDistintos).toBe(0)
    expect(c.filas[0]!.tipo).toBe('igual')
  })

  test('un acorde de más en el verso cuenta uno, no corre el resto', () => {
    const nuestra = '[G]Luz del ca[D]mino que [Em]llega'
    const otra = '[G]Luz del [C]ca[D]mino que [Em]llega'
    const c = compararVersiones({ nuestra, otra })
    expect(c.conteo.acordesDistintos).toBe(1)
    expect(c.filas[0]!.otra!.partes.filter((p) => p.distinto).map((p) => p.acorde)).toEqual(['C'])
  })

  test('mayúsculas, tildes y comas no cambian la letra', () => {
    const c = compararVersiones({
      nuestra: '[G]Ven, Señor, a mi [D]vida',
      otra: '[G]ven señor a mí [D]vida!',
    })
    expect(c.filas[0]!.tipo).toBe('igual')
  })

  test('si la otra no trae acordes, se compara solo la letra y se dice', () => {
    const otra = NUESTRA.replace(/\[[^\]]+\]/g, '')
    const c = compararVersiones({ nuestra: NUESTRA, otra })
    expect(c.otraSinAcordes).toBe(true)
    expect(c.conteo.acordesDistintos).toBe(0)
    expect(c.resumen).toBe('La otra no trae acordes · misma letra')
  })

  test('un pegado vacío no compara nada', () => {
    const c = compararVersiones({ nuestra: NUESTRA, otra: '  \n ' })
    expect(c.vacia).toBe(true)
    expect(c.filas).toEqual([])
  })

  test('marca dónde empieza cada estrofa, para separarlas en pantalla', () => {
    const c = compararVersiones({ nuestra: NUESTRA, otra: NUESTRA })
    expect(c.filas.map((f) => f.nuevaEstrofa)).toEqual([false, false, true, false, true, false])
  })

  test('las directivas ChordPro no son versos', () => {
    const c = compararVersiones({
      nuestra: '{comment: Estribillo}\n[G]Luz del [D]día',
      otra: '[G]Luz del [D]día',
    })
    expect(c.filas).toHaveLength(1)
    expect(c.filas[0]!.tipo).toBe('igual')
  })
})
