import { describe, expect, test } from 'vitest'
import { decidirSumar, leerRespuesta } from './solicitud'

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

describe('leerRespuesta', () => {
  test('una opción del guion se muestra con su etiqueta', () => {
    expect(leerRespuesta('rol', 'director')).toEqual({ texto: 'Dirijo un coro', revisar: false })
    expect(leerRespuesta('integrantes', '10-20')).toEqual({ texto: '10 a 20', revisar: false })
    expect(leerRespuesta('como_llego', 'referido')).toEqual({
      texto: 'Me lo pasó alguien del coro',
      revisar: false,
    })
  })

  test('un `revisar:` muestra el texto crudo marcado para revisar', () => {
    expect(leerRespuesta('integrantes', 'revisar: como treinta ')).toEqual({
      texto: 'como treinta',
      revisar: true,
    })
  })

  test('un `revisar:` vacío o un valor ausente no inventa nada', () => {
    expect(leerRespuesta('rol', 'revisar:  ')).toBeNull()
    expect(leerRespuesta('rol', null)).toBeNull()
    expect(leerRespuesta('rol', '')).toBeNull()
  })

  test('un valor que ya no está en el guion se muestra tal cual', () => {
    expect(leerRespuesta('rol', 'organista')).toEqual({ texto: 'organista', revisar: false })
  })
})
