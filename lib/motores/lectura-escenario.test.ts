import { describe, expect, test } from 'vitest'
import { cicloTamano, textoContextoLectura, textoFuenteCanto, nivelDeLectura } from './lectura-escenario'

/**
 * Los textos y el ciclo de la lectura Escenario (Fase 2, 2026-12-16).
 *
 * Tres funciones puras que comparten las dos pantallas de lectura: el «Aa» que
 * cicla los presets, la línea de contexto de la cabecera («1 de 5 · Entrada ·
 * Tono E») y la fuente del cancionero al pie (el mismo formato que ya usa la
 * ficha del canto).
 */
describe('cicloTamano — el Aa que cicla Pequeño → Regular → Grande', () => {
  test('avanza un preset y da la vuelta al llegar a Grande', () => {
    expect(cicloTamano(18)).toBe(22)
    expect(cicloTamano(22)).toBe(28)
    expect(cicloTamano(28)).toBe(18)
  })

  test('un píxel viejo se normaliza antes de ciclar', () => {
    // 16 queda en Pequeño: el siguiente es Regular 22.
    expect(cicloTamano(16)).toBe(22)
    // 24 queda en Regular: el siguiente es Grande 28.
    expect(cicloTamano(24)).toBe(28)
    // 32 queda en Grande: da la vuelta a Pequeño 18.
    expect(cicloTamano(32)).toBe(18)
  })
})

describe('textoContextoLectura — «N de M · Momento · Tono E»', () => {
  test('con todo, arma la línea completa', () => {
    expect(
      textoContextoLectura({ posicion: 1, total: 5, momento: 'Entrada', tono: 'E' })
    ).toBe('1 de 5 · Entrada · Tono E')
  })

  test('sin nada es vacío', () => {
    expect(textoContextoLectura({})).toBe('')
  })

  test('solo el momento', () => {
    expect(textoContextoLectura({ momento: 'Comunión' })).toBe('Comunión')
  })

  test('solo el tono', () => {
    expect(textoContextoLectura({ tono: 'F' })).toBe('Tono F')
  })

  test('posición y total, sin momento ni tono', () => {
    expect(textoContextoLectura({ posicion: 3, total: 10 })).toBe('3 de 10')
  })

  test('una posición a medias no arma «N de M»: se omite', () => {
    expect(textoContextoLectura({ posicion: 1 })).toBe('')
    expect(textoContextoLectura({ total: 5 })).toBe('')
  })

  test('momento y tono juntos', () => {
    expect(textoContextoLectura({ momento: 'Entrada', tono: 'E' })).toBe('Entrada · Tono E')
  })
})

describe('textoFuenteCanto — la fuente del cancionero al pie', () => {
  test('sin título no hay fuente', () => {
    expect(textoFuenteCanto({ fuenteTitulo: null, fuenteNumero: 180, fuentePagina: 23 })).toBe('')
    expect(textoFuenteCanto({ fuenteTitulo: null, fuenteNumero: null, fuentePagina: null })).toBe('')
  })

  test('solo el título', () => {
    expect(textoFuenteCanto({ fuenteTitulo: 'Jesús está aquí', fuenteNumero: null, fuentePagina: null })).toBe(
      'Jesús está aquí.'
    )
  })

  test('título y número', () => {
    expect(textoFuenteCanto({ fuenteTitulo: 'Jesús está aquí', fuenteNumero: 180, fuentePagina: null })).toBe(
      'Jesús está aquí, canto n.º 180.'
    )
  })

  test('título, número y página', () => {
    expect(
      textoFuenteCanto({ fuenteTitulo: 'Jesús está aquí', fuenteNumero: 180, fuentePagina: 23 })
    ).toBe('Jesús está aquí, canto n.º 180, pág. 23.')
  })

  test('título y página sin número', () => {
    expect(textoFuenteCanto({ fuenteTitulo: 'Jesús está aquí', fuenteNumero: null, fuentePagina: 23 })).toBe(
      'Jesús está aquí, pág. 23.'
    )
  })

  test('un número en cero no se dibuja (igual que la ficha)', () => {
    expect(textoFuenteCanto({ fuenteTitulo: 'Jesús está aquí', fuenteNumero: 0, fuentePagina: null })).toBe(
      'Jesús está aquí.'
    )
  })

  test('nivelDeLectura: el miembro no tiene portón Fácil en la lectura; director/admin conservan su nivel', () => {
    const miembro = { rol: 'usuario' as const, aprobado: true, rolLocal: 'miembro' as const }
    const director = { rol: 'usuario' as const, aprobado: true, rolLocal: 'director' as const }
    const admin = { rol: 'admin' as const, aprobado: true, rolLocal: null }
    expect(nivelDeLectura(miembro, 'facil')).toBe('media')
    expect(nivelDeLectura(miembro, 'alta')).toBe('alta')
    expect(nivelDeLectura(director, 'facil')).toBe('facil')
    expect(nivelDeLectura(admin, 'alta')).toBe('alta')
  })
})
