import { describe, expect, test } from 'vitest'
import { cabeceraEscenario, destinosDeNav } from './navegacion'

const miembro = { rol: 'usuario' as const, aprobado: true, rolLocal: 'miembro' as const }
const director = { rol: 'usuario' as const, aprobado: true, rolLocal: 'director' as const }
const admin = { rol: 'admin' as const, aprobado: true, rolLocal: null }

describe('destinosDeNav', () => {
  test('miembro con coro: Mi misa · Cantar · Buscar · Perfil', () => {
    expect(destinosDeNav(miembro, true)).toEqual(['mi-misa', 'cantar', 'buscar', 'perfil'])
  })

  test('director con coro: Hoy · Cantar · Misas · Perfil', () => {
    expect(destinosDeNav(director, true)).toEqual(['hoy', 'cantar', 'misas', 'perfil'])
  })

  test('admin sin coro conserva Cuentas y coros · Más', () => {
    expect(destinosDeNav(admin, false)).toEqual(['cuentas', 'mas'])
  })

  test('sin coro o sin aprobar cae en Más', () => {
    expect(destinosDeNav(miembro, false)).toEqual(['mas'])
    expect(destinosDeNav({ ...miembro, aprobado: false }, true)).toEqual(['mas'])
  })

  test('la cabecera Escenario es solo del miembro con coro', () => {
    expect(cabeceraEscenario(miembro, true)).toBe(true)
    expect(cabeceraEscenario(director, true)).toBe(false)
    expect(cabeceraEscenario(admin, false)).toBe(false)
    expect(cabeceraEscenario(miembro, false)).toBe(false)
  })
})
