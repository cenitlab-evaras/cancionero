import { describe, expect, test } from 'vitest'
import {
  ACCIONES_GESTO,
  esAccionGesto,
  gestoEfectivo,
  gestoPorDefecto,
  gestosEfectivos,
  opcionesDeGesto,
  type PermisosGesto,
} from './gestos-repertorio'

const DIRECTOR: PermisosGesto = { proximaCelebracion: true, ensayo: true, archivar: true }
const MIEMBRO: PermisosGesto = { proximaCelebracion: false, ensayo: false, archivar: false }

describe('gestos del repertorio', () => {
  test('el miembro solo elige favorita, compartir o ninguna', () => {
    expect(opcionesDeGesto(MIEMBRO).map((o) => o.valor)).toEqual(['favorita', 'compartir', 'ninguna'])
  })

  test('el director suma próxima celebración, ensayo y archivar', () => {
    expect(opcionesDeGesto(DIRECTOR).map((o) => o.valor)).toEqual([
      'favorita',
      'compartir',
      'proxima_celebracion',
      'ensayo',
      'archivar',
      'ninguna',
    ])
  })

  test('cada opción tiene una etiqueta en español', () => {
    for (const o of opcionesDeGesto(DIRECTOR)) expect(o.etiqueta.length).toBeGreaterThan(3)
  })

  test('cada capacidad del director se ofrece por separado', () => {
    const soloEnsayo = { proximaCelebracion: false, ensayo: true, archivar: false }
    expect(opcionesDeGesto(soloEnsayo).map((o) => o.valor)).toEqual(['favorita', 'compartir', 'ensayo', 'ninguna'])
  })

  test('por defecto: director → próxima celebración, ← archivar', () => {
    expect(gestoPorDefecto('derecha', DIRECTOR)).toBe('proxima_celebracion')
    expect(gestoPorDefecto('izquierda', DIRECTOR)).toBe('archivar')
  })

  test('por defecto: miembro → favorita, ← ninguna', () => {
    expect(gestoPorDefecto('derecha', MIEMBRO)).toBe('favorita')
    expect(gestoPorDefecto('izquierda', MIEMBRO)).toBe('ninguna')
  })

  test('el defecto nunca es una acción no permitida', () => {
    const sinArchivar = { proximaCelebracion: true, ensayo: true, archivar: false }
    expect(gestoPorDefecto('izquierda', sinArchivar)).toBe('ninguna')
    const sinProxima = { proximaCelebracion: false, ensayo: true, archivar: true }
    expect(gestoPorDefecto('derecha', sinProxima)).toBe('favorita')
  })

  test('sin preferencia (null) se usa el defecto del rol', () => {
    expect(gestoEfectivo('derecha', null, MIEMBRO)).toBe('favorita')
    expect(gestoEfectivo('izquierda', undefined, DIRECTOR)).toBe('archivar')
  })

  test('una preferencia permitida manda', () => {
    expect(gestoEfectivo('derecha', 'compartir', MIEMBRO)).toBe('compartir')
    expect(gestoEfectivo('izquierda', 'favorita', DIRECTOR)).toBe('favorita')
    expect(gestoEfectivo('izquierda', 'ninguna', DIRECTOR)).toBe('ninguna')
    expect(gestoEfectivo('derecha', 'ensayo', DIRECTOR)).toBe('ensayo')
  })

  test('una preferencia de director en un miembro cae al defecto', () => {
    expect(gestoEfectivo('izquierda', 'archivar', MIEMBRO)).toBe('ninguna')
    expect(gestoEfectivo('derecha', 'proxima_celebracion', MIEMBRO)).toBe('favorita')
  })

  test('un valor desconocido cae al defecto', () => {
    expect(gestoEfectivo('derecha', 'borrar_todo', DIRECTOR)).toBe('proxima_celebracion')
    expect(gestoEfectivo('derecha', '', MIEMBRO)).toBe('favorita')
  })

  test('gestosEfectivos resuelve los dos lados', () => {
    expect(gestosEfectivos({ derecha: null, izquierda: 'compartir' }, MIEMBRO)).toEqual({
      derecha: 'favorita',
      izquierda: 'compartir',
    })
  })

  test('esAccionGesto reconoce solo la lista cerrada', () => {
    for (const a of ACCIONES_GESTO) expect(esAccionGesto(a)).toBe(true)
    expect(esAccionGesto('agregar_cancionero')).toBe(false)
    expect(esAccionGesto(null)).toBe(false)
    expect(esAccionGesto(3)).toBe(false)
  })

  test('la lista cerrada coincide con el check de la base', () => {
    expect([...ACCIONES_GESTO].sort()).toEqual(
      ['archivar', 'compartir', 'ensayo', 'favorita', 'ninguna', 'proxima_celebracion'].sort()
    )
  })
})
