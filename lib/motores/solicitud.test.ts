import { describe, expect, test } from 'vitest'
import { decidirSumar } from './solicitud'

describe('decidirSumar', () => {
  test('si ya es miembro (comparando normalizado) responde el error', () => {
    expect(decidirSumar({ email: 'Maria@X.cl', miembrosDelCoro: ['maria@x.cl'] })).toEqual({
      ok: false,
      error: 'Ya es miembro de ese coro',
    })
  })

  test('ignora espacios y mayúsculas también en la lista', () => {
    expect(decidirSumar({ email: ' maria@x.cl ', miembrosDelCoro: [' MARIA@x.cl'] }).ok).toBe(false)
  })

  test('con otro correo o coro vacío, se puede sumar', () => {
    expect(decidirSumar({ email: 'maria@x.cl', miembrosDelCoro: ['juan@x.cl'] })).toEqual({ ok: true })
    expect(decidirSumar({ email: 'maria@x.cl', miembrosDelCoro: [] })).toEqual({ ok: true })
  })
})
