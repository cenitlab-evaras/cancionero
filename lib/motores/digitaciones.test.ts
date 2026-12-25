import { describe, expect, test } from 'vitest'
import { DIGITACIONES, DIGITACIONES_PROPIAS } from './digitaciones'
import { buscarDigitacion, buscarDigitaciones } from './buscar-digitacion'
import { leerCuerdas } from './chords-db'
import { acordesDeCanto } from './acordes-de-canto'
import { transponer } from './transponer'
import { CANTOS } from '../../supabase/seed/cantos.ts'

/**
 * H5 · la red que en otros hitos pone la RLS.
 *
 * H5 no crea ninguna tabla, así que no hay política que lo proteja. Lo que
 * ocupa ese lugar en la rebanada es este archivo: comprueba que el catálogo
 * cubre el repertorio REAL en TODAS las transposiciones, y que su forma es
 * consistente.
 *
 * Desde chords-db (2026-12-25) el catálogo trae `Dsus4`, `D7M` y los bajos;
 * el día que un canto pida algo que chords-db no tiene, el primer test se pone
 * rojo solo y nombra el acorde. Eso es exactamente lo que tiene que pasar.
 */

const RAICES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const SUFIJOS = ['', 'm', '7', 'm7']

/**
 * Lo que chords-db no trae y el repertorio sembrado usa. El nueve con bajo de
 * *A9/C#* no existe en chords-db en ningún tono: por eso son las doce
 * transposiciones juntas (la decisión del bajo: todo o nada, estable al
 * transponer). Si esta lista crece, un canto nuevo pide un acorde que no hay.
 */
const SIN_DIGITACION_CONOCIDA = [
  'A#9/D', 'A9/C#', 'B9/D#', 'C#9/F', 'C9/E', 'D#9/G', 'D9/F#', 'E9/G#', 'F#9/A#', 'F9/A',
  'G#9/C', 'G9/B',
]

describe('cobertura del catálogo', () => {
  test('todo acorde del repertorio sembrado tiene digitación en las 12 transposiciones, salvo los listados', () => {
    const faltantes = new Set<string>()
    for (const canto of CANTOS) {
      for (let semitonos = 0; semitonos < 12; semitonos++) {
        for (const acorde of acordesDeCanto(transponer(canto.cifrado, semitonos))) {
          if (buscarDigitacion(acorde, DIGITACIONES) === null) faltantes.add(acorde)
        }
      }
    }
    expect([...faltantes].sort()).toEqual([...SIN_DIGITACION_CONOCIDA].sort())
  })

  test('los acordes que el cancionero escribe y antes quedaban sin diagrama', () => {
    for (const raiz of RAICES) {
      for (const sufijo of ['7M', '4', 'sus4', '2', 'dim', '°7', 'm7b5', '+', 'add9', '9', '6', 'm6', 'm9', '7sus4']) {
        expect(buscarDigitacion(raiz + sufijo, DIGITACIONES), raiz + sufijo).not.toBeNull()
      }
      // El mayor y el menor con cualquier bajo.
      for (const bajo of RAICES.filter((b) => b !== raiz)) {
        expect(buscarDigitacion(`${raiz}/${bajo}`, DIGITACIONES), `${raiz}/${bajo}`).not.toBeNull()
        expect(buscarDigitacion(`${raiz}m/${bajo}`, DIGITACIONES), `${raiz}m/${bajo}`).not.toBeNull()
      }
    }
  })

  test('las 48 escritas a mano siguen siendo la primera posición de su acorde', () => {
    for (const [nombre, d] of Object.entries(DIGITACIONES_PROPIAS)) {
      expect(buscarDigitacion(nombre, DIGITACIONES)?.cuerdas, nombre).toBe(d.cuerdas)
    }
  })
})

describe('forma del catálogo', () => {
  const todas = Object.entries(DIGITACIONES).flatMap(([clave, sufijos]) =>
    Object.entries(sufijos).flatMap(([sufijo, lista]) =>
      lista.map((d, i) => ({ nombre: `${clave} ${sufijo} #${i + 1}`, d }))
    )
  )

  test('están las 12 claves de chords-db, y las propias siguen siendo 48', () => {
    expect(Object.keys(DIGITACIONES).sort()).toEqual(
      ['A', 'Ab', 'B', 'Bb', 'C', 'C#', 'D', 'E', 'Eb', 'F', 'F#', 'G'].sort()
    )
    const esperadas = RAICES.flatMap((r) => SUFIJOS.map((s) => r + s))
    expect(Object.keys(DIGITACIONES_PROPIAS).sort()).toEqual(esperadas.sort())
  })

  test('cada clave tiene los mismos sufijos: ningún acorde gana o pierde diagrama al transponer', () => {
    const sufijosDeC = Object.keys(DIGITACIONES.C).sort()
    for (const [clave, sufijos] of Object.entries(DIGITACIONES)) {
      // Los bajos cambian de nombre con la clave; se comparan los que no llevan.
      expect(
        Object.keys(sufijos).filter((s) => !s.includes('/')).sort(),
        clave
      ).toEqual(sufijosDeC.filter((s) => !s.includes('/')))
      expect(Object.keys(sufijos).filter((s) => s.includes('/')).length, clave).toBe(
        sufijosDeC.filter((s) => s.includes('/')).length
      )
    }
  })

  test('toda digitación tiene seis cuerdas, en trastes dibujables', () => {
    for (const { nombre, d } of todas) {
      expect(d.cuerdas, nombre).toMatch(/^[x0-9]{6}$|^[x0-9]{1,2}(-[x0-9]{1,2}){5}$/)
      const trastes = leerCuerdas(d.cuerdas)
      expect(trastes, nombre).toHaveLength(6)
      for (const t of trastes) if (t !== null) expect(t, nombre).toBeLessThanOrEqual(15)
      // Lo pisado cabe en la ventana de cinco trastes que dibuja el diagrama.
      const [r] = buscarDigitaciones('C', { C: { major: [d] } })
      for (const t of r.trastes) {
        if (t !== null && t > 0) {
          expect(t - r.trasteInicial, nombre).toBeGreaterThanOrEqual(0)
          expect(t - r.trasteInicial, nombre).toBeLessThan(5)
        }
      }
    }
  })

  test('la cejilla es coherente con las cuerdas que declara', () => {
    for (const { nombre, d } of todas) {
      if (!d.cejilla) continue
      const { traste, desde, hasta } = d.cejilla
      const t = leerCuerdas(d.cuerdas)
      expect(desde, nombre).toBeLessThan(hasta)
      // Las puntas pisan el traste de la cejilla, y ninguna cuerda bajo ella
      // está muda, al aire o más grave que el dedo.
      expect(t[desde], nombre).toBe(traste)
      expect(t[hasta], nombre).toBe(traste)
      for (let i = desde; i <= hasta; i++) {
        expect(t[i], `${nombre} · cuerda ${i}`).not.toBeNull()
        expect(t[i]!, `${nombre} · cuerda ${i}`).toBeGreaterThanOrEqual(traste)
      }
    }
  })

  test('las 48 propias: las mudas van desde la 6ª, nunca en el medio', () => {
    for (const [nombre, d] of Object.entries(DIGITACIONES_PROPIAS)) {
      const mudas = [...d.cuerdas].map((c, i) => (c === 'x' ? i : -1)).filter((i) => i >= 0)
      // Una muda intercalada no se puede tocar sin apagarla con la mano.
      expect(mudas, nombre).toEqual(mudas.map((_, i) => i))
    }
  })
})
