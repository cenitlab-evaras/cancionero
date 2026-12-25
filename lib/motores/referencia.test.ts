import { describe, expect, it } from 'vitest'
import { TOPE_REFERENCIA, analizarReferencia, validarReferencia } from './referencia'

describe('validarReferencia', () => {
  it('vacío o solo espacios es «sin enlace» (se borra)', () => {
    for (const v of ['', '   ', null, undefined]) expect(validarReferencia(v)).toEqual({ ok: true, url: null })
  })

  it('acepta un https y lo devuelve sin espacios alrededor', () => {
    expect(validarReferencia('  https://www.youtube.com/watch?v=dQw4w9WgXcQ  ')).toEqual({
      ok: true,
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    })
  })

  it('rechaza lo que no es https: http, javascript:, data:, ftp, sin esquema', () => {
    for (const v of [
      'http://youtube.com/watch?v=dQw4w9WgXcQ',
      'javascript:alert(1)',
      'data:text/html,hola',
      'ftp://ejemplo.cl/canto.mp3',
      'youtube.com/watch?v=dQw4w9WgXcQ',
      'https//youtube.com',
    ]) {
      const r = validarReferencia(v)
      expect(r.ok, v).toBe(false)
    }
  })

  it('rechaza un enlace con usuario o clave, o sin dominio de verdad', () => {
    expect(validarReferencia('https://yo:clave@ejemplo.cl/a').ok).toBe(false)
    expect(validarReferencia('https://localhost/a').ok).toBe(false)
  })

  it('rechaza espacios o saltos de línea dentro del enlace', () => {
    expect(validarReferencia('https://ejemplo.cl/un canto').ok).toBe(false)
    expect(validarReferencia('https://ejemplo.cl/a\nb').ok).toBe(false)
  })

  it(`tope de ${TOPE_REFERENCIA} caracteres`, () => {
    const base = 'https://ejemplo.cl/'
    expect(validarReferencia(base + 'a'.repeat(TOPE_REFERENCIA - base.length)).ok).toBe(true)
    const largo = validarReferencia(base + 'a'.repeat(TOPE_REFERENCIA - base.length + 1))
    expect(largo).toEqual({ ok: false, mensaje: `El enlace puede tener hasta ${TOPE_REFERENCIA} caracteres.` })
  })

  it('lo que no es texto no pasa', () => {
    expect(validarReferencia(42).ok).toBe(false)
  })
})

describe('analizarReferencia', () => {
  const embed = (id: string, q = '') => `https://www.youtube-nocookie.com/embed/${id}${q}`

  it('sin enlace, nada', () => {
    expect(analizarReferencia(null)).toBeNull()
  })

  it('YouTube en todas sus formas se incrusta desde youtube-nocookie', () => {
    const id = 'dQw4w9WgXcQ'
    for (const url of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtube.com/watch?v=${id}&list=PL123`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://music.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube.com/live/${id}`,
      `https://www.youtube-nocookie.com/embed/${id}`,
    ]) {
      expect(analizarReferencia(url), url).toEqual({ tipo: 'youtube', url, embed: embed(id) })
    }
  })

  it('respeta el segundo de inicio de YouTube (t=90, t=1m30s, start=90)', () => {
    const id = 'dQw4w9WgXcQ'
    expect(analizarReferencia(`https://youtu.be/${id}?t=90`)).toMatchObject({ embed: embed(id, '?start=90') })
    expect(analizarReferencia(`https://www.youtube.com/watch?v=${id}&t=1m30s`)).toMatchObject({
      embed: embed(id, '?start=90'),
    })
    expect(analizarReferencia(`https://www.youtube.com/embed/${id}?start=90`)).toMatchObject({
      embed: embed(id, '?start=90'),
    })
  })

  it('un YouTube sin video reconocible (un canal, una lista) se abre fuera', () => {
    expect(analizarReferencia('https://www.youtube.com/@coro')).toEqual({
      tipo: 'enlace',
      url: 'https://www.youtube.com/@coro',
      sitio: 'YouTube',
    })
    expect(analizarReferencia('https://www.youtube.com/watch?v=corto')).toMatchObject({ tipo: 'enlace' })
  })

  it('un dominio que solo se parece a YouTube no se incrusta', () => {
    expect(analizarReferencia('https://youtube.com.ejemplo.cl/watch?v=dQw4w9WgXcQ')).toMatchObject({
      tipo: 'enlace',
      sitio: 'youtube.com.ejemplo.cl',
    })
  })

  it('los demás se abren fuera, con el nombre del sitio', () => {
    expect(analizarReferencia('https://open.spotify.com/track/abc')).toEqual({
      tipo: 'enlace',
      url: 'https://open.spotify.com/track/abc',
      sitio: 'Spotify',
    })
    expect(analizarReferencia('https://soundcloud.com/coro/canto')).toMatchObject({ sitio: 'SoundCloud' })
    expect(analizarReferencia('https://music.apple.com/cl/album/x')).toMatchObject({ sitio: 'Apple Music' })
    expect(analizarReferencia('https://www.ejemplo.cl/canto.mp3')).toMatchObject({ sitio: 'ejemplo.cl' })
  })

  it('lo que no pasa la validación no se analiza', () => {
    expect(analizarReferencia('javascript:alert(1)')).toBeNull()
  })
})
