import { describe, expect, test } from 'vitest'
import {
  aChordPro,
  ajustarASilaba,
  cambiosDe,
  modeloDeCifrado,
  moverAcorde,
  moverLinea,
  soloCambianPosiciones,
  tocadosDe,
  topeDe,
} from './editar-acordes'
import { renderizarCifrado } from './renderizar-cifrado'

/**
 * Editar acordes sobre la letra (docs/superpowers/specs/2026-12-25-editar-acordes-design.md).
 *
 * Lo que este motor tiene que garantizar:
 *
 *  1. **Que el acorde que se mueve es el que se tocó**: el `id` es el mismo
 *     ordinal que pinta `renderizarCifrado`, entre veinte `[G]` iguales.
 *  2. **Que un acorde pasa sobre otro** (el arrastre de antes no lo dejaba) y
 *     la línea se reordena sola.
 *  3. **Que el guardado solo cambia posiciones**: misma letra, mismos acordes,
 *     y los que no se tocaron en su lugar. Si no, el servidor no escribe.
 *  4. **Que sin cambios el cifrado vuelve idéntico byte a byte**: lo que no se
 *     tocó no aparece en el diff del historial.
 */

const CANTO = [
  '{title: Surge Valentía}',
  '[G] [D]',
  '[G]Surge va[C]lentía en el [D]corazón',
  '{comment: Coro [G]}',
  '',
  'cami[Em]nos sinuo[C]sos',
].join('\n')

describe('modeloDeCifrado', () => {
  test('un verso por línea con acordes, con su columna real y el ordinal de la lectura', () => {
    const m = modeloDeCifrado(CANTO)
    expect(m.versos.map((v) => v.linea)).toEqual([1, 2, 5])
    expect(m.versos[1]).toMatchObject({
      texto: 'Surge valentía en el corazón',
      soloAcordes: false,
      acordes: [
        { id: 2, acorde: 'G', columna: 0 },
        { id: 3, acorde: 'C', columna: 8 },
        { id: 4, acorde: 'D', columna: 21 },
      ],
    })
    // El `{comment:}` no cuenta: sus corchetes no son acordes tocables.
    expect(m.versos[2].acordes.map((a) => a.id)).toEqual([5, 6])
  })

  test('los ids coinciden con los `indice` de renderizarCifrado', () => {
    const m = modeloDeCifrado(CANTO)
    const ids = m.versos.flatMap((v) => v.acordes.map((a) => `${a.id}:${a.acorde}`))
    const pintados = renderizarCifrado(CANTO).lineas.flatMap((l) =>
      l.acordes.map((a) => `${a.indice}:${a.acorde}`)
    )
    expect(ids).toEqual(pintados)
  })

  test('marca las líneas solo de acordes', () => {
    const m = modeloDeCifrado(CANTO)
    expect(m.versos[0].soloAcordes).toBe(true)
    expect(m.versos[1].soloAcordes).toBe(false)
  })
})

describe('aChordPro', () => {
  test('sin cambios devuelve el cifrado idéntico, byte a byte', () => {
    expect(aChordPro(modeloDeCifrado(CANTO))).toBe(CANTO)
    const conCR = 'a[G]mor\r\n[C]paz\r\n'
    expect(aChordPro(modeloDeCifrado(conCR))).toBe(conCR)
  })

  test('solo se rearma la línea tocada', () => {
    const m = moverAcorde(modeloDeCifrado(CANTO), 3, 9)
    const lineas = aChordPro(m).split('\n')
    expect(lineas[2]).toBe('[G]Surge val[C]entía en el [D]corazón')
    expect(lineas.filter((l, i) => l !== CANTO.split('\n')[i])).toHaveLength(1)
  })
})

describe('moverAcorde', () => {
  test('pasa sobre el vecino y la línea se reordena', () => {
    // [C] (col 8) cruza a [D] (col 21) y cae en «corazón» (col 24).
    const m = moverAcorde(modeloDeCifrado(CANTO), 3, 24)
    expect(m.versos[1].acordes.map((a) => [a.acorde, a.columna])).toEqual([
      ['G', 0],
      ['D', 21],
      ['C', 24],
    ])
    expect(aChordPro(m).split('\n')[2]).toBe('[G]Surge valentía en el [D]cor[C]azón')
  })

  test('el id sigue al acorde aunque cambie de orden', () => {
    const m = moverAcorde(modeloDeCifrado(CANTO), 3, 24)
    expect(m.versos[1].acordes.find((a) => a.id === 3)?.acorde).toBe('C')
  })

  test('en la misma columna que otro conserva el orden: para cruzar hay que pasarlo', () => {
    const m = moverAcorde(modeloDeCifrado(CANTO), 3, 21)
    expect(aChordPro(m).split('\n')[2]).toBe('[G]Surge valentía en el [C][D]corazón')
    const m2 = moverAcorde(modeloDeCifrado(CANTO), 4, 8)
    expect(aChordPro(m2).split('\n')[2]).toBe('[G]Surge va[C][D]lentía en el corazón')
  })

  test('no sale de la letra: tope en 0 y en el largo del verso', () => {
    const m = modeloDeCifrado(CANTO)
    expect(moverAcorde(m, 3, -5).versos[1].acordes[1].columna).toBe(0)
    const largo = m.versos[1].texto.length
    expect(moverAcorde(m, 3, 500).versos[1].acordes.at(-1)?.columna).toBe(largo)
  })

  test('línea solo de acordes: tope en el largo actual + 8, rellena con espacios', () => {
    const m = modeloDeCifrado(CANTO)
    expect(topeDe(m.versos[0])).toBe(1 + 8)
    const movido = moverAcorde(m, 1, 99)
    expect(movido.versos[0].acordes[1].columna).toBe(9)
    expect(aChordPro(movido).split('\n')[1]).toBe('[G]         [D]')
  })

  test('un id que no existe no cambia nada', () => {
    const m = modeloDeCifrado(CANTO)
    expect(moverAcorde(m, 99, 3)).toBe(m)
  })

  test('no muta el modelo de entrada (la pila de deshacer depende de eso)', () => {
    const m = modeloDeCifrado(CANTO)
    const copia = JSON.stringify(m)
    moverAcorde(m, 3, 24)
    expect(JSON.stringify(m)).toBe(copia)
  })
})

describe('moverLinea', () => {
  test('corre todos los acordes del verso una letra, conservando sus distancias', () => {
    const m = moverLinea(modeloDeCifrado(CANTO), 2, 1)
    expect(m.versos[1].acordes.map((a) => a.columna)).toEqual([1, 9, 22])
    expect(moverLinea(m, 2, -1).versos[1].acordes.map((a) => a.columna)).toEqual([0, 8, 21])
  })

  test('si uno llega al borde, no se mueve ninguno', () => {
    const m = modeloDeCifrado(CANTO)
    // [G] está en 0: no se puede correr a la izquierda.
    expect(moverLinea(m, 2, -1)).toBe(m)
    const alFinal = moverAcorde(m, 4, m.versos[1].texto.length)
    expect(moverLinea(alFinal, 2, 1)).toBe(alFinal)
  })

  test('los amontonados en la misma columna real no se separan', () => {
    const m = moverLinea(modeloDeCifrado('ama[C][G]ble'), 0, 1)
    expect(aChordPro(m)).toBe('amab[C][G]le')
  })

  test('una línea sin verso no cambia nada', () => {
    const m = modeloDeCifrado(CANTO)
    expect(moverLinea(m, 4, 1)).toBe(m)
  })
})

describe('ajustarASilaba', () => {
  const texto = 'caminos sinuosos'
  //             0123456789012345

  test('va al inicio de la sílaba más cercana', () => {
    // ca·mi·nos · si·nuo·sos → 0 2 4 8 10 13, final 16
    expect(ajustarASilaba(texto, 1)).toBe(0)
    expect(ajustarASilaba(texto, 3)).toBe(2) // empate: gana la de la izquierda
    expect(ajustarASilaba(texto, 11)).toBe(10)
    expect(ajustarASilaba(texto, 12)).toBe(13)
  })

  test('el final de la letra es una parada: el acorde que cierra no entra en la última palabra', () => {
    expect(ajustarASilaba(texto, 16)).toBe(16)
    expect(ajustarASilaba(texto, 15)).toBe(16)
    expect(ajustarASilaba('corazón   ', 9)).toBe(7)
  })

  test('sin letra (línea solo de acordes) la columna queda tal cual', () => {
    expect(ajustarASilaba('   ', 2)).toBe(2)
  })
})

describe('cambiosDe y tocadosDe', () => {
  test('cuentan los acordes que quedaron en otra columna', () => {
    const original = modeloDeCifrado(CANTO)
    let m = moverAcorde(original, 3, 24)
    m = moverLinea(m, 5, 1)
    expect(cambiosDe(original, m)).toBe(3)
    expect(tocadosDe(original, m)).toEqual([3, 5, 6])
  })

  test('mover y volver no es un cambio', () => {
    const original = modeloDeCifrado(CANTO)
    const ida = moverAcorde(original, 3, 24)
    expect(cambiosDe(original, moverAcorde(ida, 3, 8))).toBe(0)
  })
})

describe('soloCambianPosiciones', () => {
  const original = modeloDeCifrado(CANTO)

  test('acepta lo que hizo el editor, también con cruces', () => {
    const m = moverLinea(moverAcorde(original, 3, 24), 5, 1)
    expect(soloCambianPosiciones(CANTO, aChordPro(m), tocadosDe(original, m))).toBe(true)
    const intro = moverAcorde(original, 1, 9)
    expect(soloCambianPosiciones(CANTO, aChordPro(intro), tocadosDe(original, intro))).toBe(true)
  })

  test('sin cambios también vale', () => {
    expect(soloCambianPosiciones(CANTO, CANTO, [])).toBe(true)
  })

  test('rechaza un cambio de letra', () => {
    const otro = CANTO.replace('sinuo', 'sinu0')
    expect(soloCambianPosiciones(CANTO, otro, [5, 6])).toBe(false)
  })

  test('rechaza un acorde cambiado, agregado o borrado', () => {
    expect(soloCambianPosiciones(CANTO, CANTO.replace('[Em]', '[E]'), [5])).toBe(false)
    expect(soloCambianPosiciones(CANTO, CANTO.replace('sos', 's[A]os'), [5, 6])).toBe(false)
    expect(soloCambianPosiciones(CANTO, CANTO.replace('[Em]', ''), [5])).toBe(false)
  })

  test('rechaza un acorde que pasa a otra línea', () => {
    const otro = CANTO.replace('[D]corazón', 'corazón').replace('cami[Em]', 'cami[D][Em]')
    expect(soloCambianPosiciones(CANTO, otro, [4])).toBe(false)
  })

  test('rechaza mover una columna que no se tocó', () => {
    const m = moverAcorde(original, 3, 24)
    expect(soloCambianPosiciones(CANTO, aChordPro(m), [])).toBe(false)
    expect(soloCambianPosiciones(CANTO, aChordPro(m), [4])).toBe(false)
    expect(soloCambianPosiciones(CANTO, aChordPro(m), [3])).toBe(true)
  })

  test('rechaza tocar las líneas que no son de acordes', () => {
    expect(soloCambianPosiciones(CANTO, CANTO.replace('{comment: Coro [G]}', '{comment: Coro [D]}'), [])).toBe(false)
    expect(soloCambianPosiciones(CANTO, CANTO + '\n', [])).toBe(false)
    expect(soloCambianPosiciones(CANTO, CANTO.replace('Surge Valentía}', 'Otra}'), [])).toBe(false)
  })
})
