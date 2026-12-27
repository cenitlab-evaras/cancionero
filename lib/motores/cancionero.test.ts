import { describe, expect, it } from 'vitest'
import {
  armarCancioneroSinConexion,
  cancionerosVigentes,
  leerCancionerosGuardados,
  programaPublico,
  TOPE_CANCIONEROS_GUARDADOS,
  type CancioneroSinConexion,
} from './cancionero'

describe('programaPublico', () => {
  it('solo trae letra el canto público y no archivado; conserva orden y rótulo', () => {
    const p = programaPublico([
      { titulo: 'Uno', rotulo: 'Entrada', letraPublica: true, archivado: false, letra: 'hola' },
      { titulo: 'Dos', rotulo: null, letraPublica: false, archivado: false, letra: 'no debería' },
      { titulo: 'Tres', rotulo: 'Despedida', letraPublica: true, archivado: true, letra: 'tampoco' },
    ])
    expect(p).toEqual([
      { titulo: 'Uno', rotulo: 'Entrada', letra: 'hola' },
      { titulo: 'Dos', rotulo: null, letra: null },
      { titulo: 'Tres', rotulo: 'Despedida', letra: null },
    ])
  })
  it('vuelve a quitar acordes por si acaso', () => {
    const [f] = programaPublico([{ titulo: 'A', rotulo: null, letraPublica: true, archivado: false, letra: '[C]hola' }])
    expect(f.letra).toBe('hola')
  })
  it('letra vacía queda en null', () => {
    const [f] = programaPublico([{ titulo: 'A', rotulo: null, letraPublica: true, archivado: false, letra: '' }])
    expect(f.letra).toBeNull()
  })
  it('lista vacía', () => {
    expect(programaPublico([])).toEqual([])
  })
})

describe('armarCancioneroSinConexion', () => {
  it('transpone el cifrado y el tono', () => {
    const c = armarCancioneroSinConexion({
      cancioneroId: 'c1',
      titulo: 'Misa de mi abuelita',
      ahora: '2026-12-27T10:00:00Z',
      mostrarAcordes: true, latina: false, tamanoLetra: 22,
      cantos: [{ filaId: 'f1', titulo: 'Hola', rotulo: 'Entrada', cifrado: '[C]hola', tonalidadOriginal: 'C', transposicion: 2 }],
    })
    expect(c.version).toBe(1)
    expect(c.guardadoEn).toBe('2026-12-27T10:00:00Z')
    expect(c.cantos).toEqual([{ filaId: 'f1', titulo: 'Hola', rotulo: 'Entrada', tono: 'D', cifrado: '[D]hola' }])
  })
  it('sin tonalidad original el tono es null', () => {
    const c = armarCancioneroSinConexion({
      cancioneroId: 'c1', titulo: 't', ahora: 'x', mostrarAcordes: true, latina: false, tamanoLetra: 22,
      cantos: [{ filaId: 'f1', titulo: 'Hola', rotulo: null, cifrado: '[C]hola', tonalidadOriginal: null, transposicion: 0 }],
    })
    expect(c.cantos[0].tono).toBeNull()
    expect(c.cantos[0].cifrado).toBe('[C]hola')
  })
  it('con cero cantos no falla', () => {
    expect(armarCancioneroSinConexion({ cancioneroId: 'c', titulo: 't', ahora: 'x', mostrarAcordes: false, latina: true, tamanoLetra: 18, cantos: [] }).cantos).toEqual([])
  })
})

const paquete = (id: string, guardadoEn: string): CancioneroSinConexion => ({
  version: 1, cancioneroId: id, titulo: `T ${id}`, guardadoEn, mostrarAcordes: true, latina: false, tamanoLetra: 22, cantos: [],
})

describe('cancionerosVigentes', () => {
  it('uno por cancionero (el más nuevo) y a lo más el tope, los más recientes', () => {
    const lista = [
      paquete('a', '2026-12-01'), paquete('b', '2026-12-02'), paquete('c', '2026-12-03'),
      paquete('d', '2026-12-04'), paquete('e', '2026-12-05'), paquete('f', '2026-12-06'),
      paquete('a', '2026-12-07'),
    ]
    const v = cancionerosVigentes(lista)
    expect(v).toHaveLength(TOPE_CANCIONEROS_GUARDADOS)
    expect(new Set(v.map((c) => c.cancioneroId)).size).toBe(5)
    expect(v.find((c) => c.cancioneroId === 'a')?.guardadoEn).toBe('2026-12-07')
    expect(v.some((c) => c.cancioneroId === 'b')).toBe(false)
    expect(v[0].cancioneroId).toBe('a')
  })
})

describe('leerCancionerosGuardados', () => {
  it('lo que no es JSON da lista vacía', () => {
    expect(leerCancionerosGuardados('no es json')).toEqual([])
    expect(leerCancionerosGuardados(null)).toEqual([])
    expect(leerCancionerosGuardados('{"a":1}')).toEqual([])
  })
  it('descarta lo que no tiene la forma', () => {
    const bueno = paquete('a', '2026-12-01')
    const conCanto = { ...paquete('b', '2026-12-02'), cantos: [{ filaId: 'f', titulo: 't', rotulo: null, tono: null, cifrado: 'x' }] }
    const malo = { version: 1, titulo: 'sin id', guardadoEn: 'x', cantos: [] }
    const cantoMalo = { ...paquete('c', 'x'), cantos: [{ filaId: 'f' }] }
    const sinPreferencias = { version: 1, cancioneroId: 'd', titulo: 't', guardadoEn: 'x', cantos: [] }
    expect(leerCancionerosGuardados(JSON.stringify([bueno, malo, conCanto, cantoMalo, sinPreferencias]))).toEqual([bueno, conCanto])
  })
})
