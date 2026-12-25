import { describe, expect, test } from 'vitest'
import { buscarDigitacion, buscarDigitaciones, combinarCatalogos } from './buscar-digitacion'
import { DIGITACIONES, type Catalogo } from './digitaciones'

/**
 * H5 · docs/PRD.md §9 y §15 paso 2.
 *
 * Los dos invariantes que el PRD nombra con todas las letras —`C` → `x32010` y
 * `H9` → `null` sin lanzar— están afirmados abajo con esos literales.
 */

describe('buscarDigitacion', () => {
  test('INVARIANTE §9 · C devuelve x32010', () => {
    const d = buscarDigitacion('C', DIGITACIONES)!
    expect(d.cuerdas).toBe('x32010')
    expect(d.trastes).toEqual([null, 3, 2, 0, 1, 0])
    expect(d.trasteInicial).toBe(1)
  })

  test('INVARIANTE §9 · un acorde inexistente devuelve null y NO lanza', () => {
    expect(() => buscarDigitacion('H9', DIGITACIONES)).not.toThrow()
    expect(buscarDigitacion('H9', DIGITACIONES)).toBeNull()
  })

  test('la cuerda muda es null, no cero: son cosas distintas', () => {
    // `0` se dibuja como un círculo (al aire); `null`, como una x (no suena).
    // Confundirlos hace sonar una cuerda que no va.
    const d = buscarDigitacion('C', DIGITACIONES)!
    expect(d.trastes[0]).toBeNull()
    expect(d.trastes[3]).toBe(0)
  })

  test('la entrada vacía o basura devuelve null sin lanzar', () => {
    for (const basura of ['', '   ', '[C]', '???']) {
      expect(() => buscarDigitacion(basura, DIGITACIONES)).not.toThrow()
      expect(buscarDigitacion(basura, DIGITACIONES)).toBeNull()
    }
  })

  test('un bemol de entrada resuelve a la misma digitación que su sostenido', () => {
    // El catálogo está en sostenidos porque `transponer` emite sostenidos, pero
    // un cifrado sin transponer puede traer `Bb` escrito a mano.
    expect(buscarDigitacion('Bb', DIGITACIONES)?.cuerdas).toBe(
      buscarDigitacion('A#', DIGITACIONES)?.cuerdas
    )
  })

  test('los casos del cancionero que antes salían «Sin diagrama»', () => {
    expect(buscarDigitacion('D7M', DIGITACIONES)?.cuerdas).toBe('xx0222')
    expect(buscarDigitacion('E4', DIGITACIONES)?.cuerdas).toBe('022200')
    // G/B: el bajo si va en la 5ª cuerda, traste 2.
    expect(buscarDigitacion('G/B', DIGITACIONES)?.trastes[1]).toBe(2)
    expect(buscarDigitacion('Bb', DIGITACIONES)).toEqual(buscarDigitacion('A#', DIGITACIONES))
  })

  test('un acorde con bajo se busca con su bajo, y si chords-db no lo trae, null (decisión 2026-12-25)', () => {
    // D/F#: el F# va en la 6ª cuerda, traste 2.
    expect(buscarDigitacion('D/F#', DIGITACIONES)?.trastes[0]).toBe(2)
    expect(buscarDigitacion('Am/G', DIGITACIONES)?.trastes[0]).toBe(3)
    // No cae al acorde base: el diagrama de A9 no dice dónde va el C#.
    expect(buscarDigitacion('A9/C#', DIGITACIONES)).toBeNull()
    expect(buscarDigitaciones('A9/C#', DIGITACIONES)).toEqual([])
  })

  test('un bajo en bemol resuelve igual que en sostenido', () => {
    // chords-db escribe `/Eb` en C pero el cifrado transpuesto dice `C/D#`.
    expect(buscarDigitacion('C/D#', DIGITACIONES)).not.toBeNull()
    expect(buscarDigitacion('C/D#', DIGITACIONES)).toEqual(buscarDigitacion('C/Eb', DIGITACIONES))
  })

  test('varias posiciones: la primera es la recomendada y no se repiten', () => {
    const g = buscarDigitaciones('G', DIGITACIONES)
    expect(g.length).toBeGreaterThan(1)
    expect(g[0].cuerdas).toBe('320003')
    expect(new Set(g.map((d) => d.cuerdas)).size).toBe(g.length)
  })

  test('un acorde con cejilla la declara, con su traste y sus cuerdas', () => {
    const f = buscarDigitacion('F', DIGITACIONES)!
    expect(f.cejilla).toEqual({ traste: 1, desde: 0, hasta: 5 })

    // F#m lleva cejilla en el 2 pero se dibuja DESDE LA CEJUELA: cabe entero en
    // la ventana de cinco trastes, y así lo imprime cualquier cancionero. El
    // traste de la cejilla y el inicio del diagrama son cosas distintas.
    const fsm = buscarDigitacion('F#m', DIGITACIONES)!
    expect(fsm.cuerdas).toBe('244222')
    expect(fsm.cejilla).toEqual({ traste: 2, desde: 0, hasta: 5 })
    expect(fsm.trasteInicial).toBe(1)
  })

  test('un acorde alto sí desplaza la ventana y muestra su número de traste', () => {
    // G#m (466444) no llega a la cejuela: el diagrama arranca en el 4. Es uno
    // de los seis acordes de *Abre tu jardín*, o sea que el caso se ve en la
    // pantalla de la verificación, no en un test de laboratorio.
    const gsm = buscarDigitacion('G#m', DIGITACIONES)!
    expect(gsm.cuerdas).toBe('466444')
    expect(gsm.trasteInicial).toBe(4)
  })

  test('un acorde sin cejilla la deja en null, no en undefined', () => {
    expect(buscarDigitacion('C', DIGITACIONES)!.cejilla).toBeNull()
  })

  test('el catálogo es del llamador: el motor no trae el dato adentro', () => {
    const falso: Catalogo = { D: { major: [{ cuerdas: '000000' }] } }
    expect(buscarDigitacion('D', falso)?.cuerdas).toBe('000000')
    expect(buscarDigitacion('C', falso)).toBeNull()
  })

  describe('trasteInicial · la ventana que dibuja el diagrama', () => {
    const catalogo: Catalogo = {
      C: {
        major: [{ cuerdas: '688886' }],
        minor: [{ cuerdas: 'x35553' }],
        '7': [{ cuerdas: '022100' }],
        maj7: [{ cuerdas: 'x24442' }],
        sus4: [{ cuerdas: 'x-0-7-7-10-9' }],
      },
    }
    const Alto = 'C'
    const Medio = 'Cm'
    const Abierto = 'C7'
    const Bajo = 'C7M'

    test('arranca en 1 cuando hay cuerdas al aire', () => {
      expect(buscarDigitacion(Abierto, catalogo)!.trasteInicial).toBe(1)
    })

    test('arranca en 1 si todo cabe en los cinco primeros trastes', () => {
      // Sin cuerdas al aire, pero la cejuela sigue siendo la referencia útil.
      expect(buscarDigitacion(Bajo, catalogo)!.trasteInicial).toBe(1)
    })

    test('se desplaza al traste más grave pisado cuando el acorde es alto', () => {
      expect(buscarDigitacion(Alto, catalogo)!.trasteInicial).toBe(6)
      expect(buscarDigitacion(Medio, catalogo)!.trasteInicial).toBe(1)
    })

    test('con cuerdas al aire, si lo pisado no cabe desde la cejuela, la ventana sube igual', () => {
      const d = buscarDigitacion('Csus4', catalogo)!
      expect(d.trastes).toEqual([null, 0, 7, 7, 10, 9])
      expect(d.trasteInicial).toBe(7)
    })
  })
})

describe('combinarCatalogos', () => {
  test('las propias van primero en su acorde y no se duplican', () => {
    const chordsDb: Catalogo = { Eb: { minor: [{ cuerdas: 'x-x-13-11-11-11' }, { cuerdas: 'xx1342' }] } }
    const c = combinarCatalogos({ 'D#m': { cuerdas: 'xx1342' } }, chordsDb)
    expect(c.Eb.minor.map((d) => d.cuerdas)).toEqual(['xx1342', 'x-x-13-11-11-11'])
    // No toca el catálogo que recibió.
    expect(chordsDb.Eb.minor).toHaveLength(2)
  })

  test('una propia sin entrada en chords-db crea la suya', () => {
    const c = combinarCatalogos({ C: { cuerdas: 'x32010' } }, {})
    expect(c.C.major).toEqual([{ cuerdas: 'x32010' }])
  })
})
