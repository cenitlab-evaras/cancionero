import { describe, expect, test } from 'vitest'
import {
  acotarContexto,
  capturasParaBorrar,
  esJpeg,
  medidaReducida,
  mostrarContador,
  quedanHoy,
  revisarFeedback,
  rutaDeCaptura,
  TOPE_IMAGEN,
} from './feedback'

const ahora = new Date('2026-12-22T12:00:00Z')

function jpeg(largo: number): Uint8Array {
  const b = new Uint8Array(largo)
  b.set([0xff, 0xd8, 0xff, 0xe0])
  return b
}

function png(largo: number): Uint8Array {
  const b = new Uint8Array(largo)
  b.set([0x89, 0x50, 0x4e, 0x47])
  return b
}

describe('revisarFeedback (texto)', () => {
  test('vacío o solo espacios: pide contar algo', () => {
    const esperado = { ok: false, mensaje: 'Cuéntanos qué pasó o qué te gustaría.' }
    expect(revisarFeedback({ texto: '' })).toEqual(esperado)
    expect(revisarFeedback({ texto: '   \n\t ' })).toEqual(esperado)
    expect(revisarFeedback({ texto: undefined })).toEqual(esperado)
    expect(revisarFeedback({ texto: 42 })).toEqual(esperado)
  })
  test('2.000 caracteres pasa; 2.001 no, y el mensaje dice «2.000»', () => {
    expect(revisarFeedback({ texto: 'a'.repeat(2000) }).ok).toBe(true)
    const r = revisarFeedback({ texto: 'a'.repeat(2001) })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.mensaje).toContain('2.000')
  })
  test('el límite se mide sobre el texto recortado, que es el que se devuelve', () => {
    const r = revisarFeedback({ texto: `  ${'a'.repeat(2000)}  ` })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.texto).toBe('a'.repeat(2000))
  })
})

describe('revisarFeedback (tipo, ruta, contexto)', () => {
  test('tipo: falla e idea se quedan; lo demás es null', () => {
    const tipo = (t: unknown) => {
      const r = revisarFeedback({ texto: 'hola', tipo: t })
      return r.ok ? r.tipo : 'rechazado'
    }
    expect(tipo('falla')).toBe('falla')
    expect(tipo('idea')).toBe('idea')
    expect(tipo('x')).toBeNull()
    expect(tipo(undefined)).toBeNull()
    expect(tipo(3)).toBeNull()
  })
  test('ruta: solo rutas internas; se corta a 500', () => {
    const ruta = (v: unknown) => {
      const r = revisarFeedback({ texto: 'hola', ruta: v })
      return r.ok ? r.ruta : 'rechazado'
    }
    expect(ruta('/misas?x=1')).toBe('/misas?x=1')
    expect(ruta('/')).toBe('/')
    expect(ruta('//evil')).toBeNull()
    expect(ruta('https://x')).toBeNull()
    expect(ruta('javascript:alert(1)')).toBeNull()
    expect(ruta('misas')).toBeNull()
    // Los navegadores leen «\» como «/» y descartan tab y salto de línea:
    // estas rutas terminarían como «//evil» en un href.
    expect(ruta('/\\evil')).toBeNull()
    expect(ruta('/\tevil')).toBeNull()
    expect(ruta('/\n/evil')).toBeNull()
    expect(ruta('/\t/evil')).toBeNull()
    expect(ruta('/\r/evil')).toBeNull()
    expect(ruta('/a\u0000b')).toBeNull()
    expect(ruta('/a\u007fb')).toBeNull()
    expect(ruta(undefined)).toBeNull()
    expect(ruta(5)).toBeNull()
    expect(ruta('/' + 'a'.repeat(700))).toHaveLength(500)
    // Cortar a 500 no parte un emoji en dos mitades.
    const cortada = ruta('/' + 'a'.repeat(498) + '😀😀') as string
    expect(Array.from(cortada)).toHaveLength(500)
    expect(cortada.endsWith('😀')).toBe(true)
  })
  test('contexto: descarta claves desconocidas y valores de otro tipo; corta strings a 120', () => {
    const r = revisarFeedback({
      texto: 'hola',
      contexto: {
        pantalla: 'p'.repeat(300),
        titulo: 'Abre tu jardín',
        letra: 18,
        acordes: true,
        ancho: 360,
        alto: 640,
        intruso: 'x',
        misa: { a: 1 },
        tono: ['G'],
        tema: 5,
        navegador: null,
        version: undefined,
      },
    })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.contexto).toEqual({
        pantalla: 'p'.repeat(120),
        titulo: 'Abre tu jardín',
        letra: 18,
        acordes: true,
        ancho: 360,
        alto: 640,
      })
    }
  })
  test('contexto: números no finitos y tipos cruzados se descartan', () => {
    const r = revisarFeedback({
      texto: 'hola',
      contexto: { letra: Number.NaN, ancho: Infinity, alto: '640', acordes: 'si' },
    })
    expect(r.ok && r.contexto).toEqual({})
  })
  test('contexto: cortar a 120 no parte un emoji (código por código, no por unidad UTF-16)', () => {
    const r = revisarFeedback({ texto: 'hola', contexto: { titulo: 'a'.repeat(119) + '😀😀' } })
    expect(r.ok && r.contexto.titulo).toBe('a'.repeat(119) + '😀')
    const sinHuerfanas = (s: string) => s === s.toWellFormed()
    expect(r.ok && sinHuerfanas(r.contexto.titulo as string)).toBe(true)
  })
  test('contexto: quita caracteres de control y sustitutos sueltos', () => {
    const r = revisarFeedback({
      texto: 'hola',
      contexto: { titulo: 'Abre\u0000 tu\n jardín\u007f\u0085', misa: 'a\ud83db', tono: 'x\ude00y' },
    })
    expect(r.ok && r.contexto).toEqual({ titulo: 'Abre tu jardín', misa: 'ab', tono: 'xy' })
  })
  test('contexto: el canto de «Reportar un error» llega como su id (uuid, en minúsculas)', () => {
    const id = '0C30026D-D6FD-44A9-B35C-42C613E44A5E'
    const r = revisarFeedback({ texto: 'el acorde está mal', tipo: 'falla', contexto: { canto: id, titulo: 'Verás' } })
    expect(r.ok && r.contexto).toEqual({ canto: id.toLowerCase(), titulo: 'Verás' })
  })
  test('contexto: un canto que no es un uuid se descarta (no arma un enlace con cualquier cosa)', () => {
    for (const canto of ['../admin', 'abc', '0c30026d-d6fd-44a9-b35c-42c613e44a5e/editar', 7, null]) {
      const r = revisarFeedback({ texto: 'hola', contexto: { canto } })
      expect(r.ok && r.contexto).toEqual({})
    }
  })
  test('contexto que no es un objeto: vacío', () => {
    for (const c of [undefined, null, 'x', 7, ['a']]) {
      const r = revisarFeedback({ texto: 'hola', contexto: c })
      expect(r.ok && r.contexto).toEqual({})
    }
  })
})

describe('acotarContexto (tope de bytes de la columna)', () => {
  test('dentro del tope se queda; pasado el tope se vacía', () => {
    const contexto = { titulo: 'a'.repeat(100) }
    expect(acotarContexto(contexto, 4000)).toEqual(contexto)
    expect(acotarContexto(contexto, 50)).toEqual({})
  })
  test('el tope se mide en bytes UTF-8, no en caracteres', () => {
    const contexto = { titulo: '😀'.repeat(10) } // 10 caracteres, 40 bytes + el JSON
    expect(acotarContexto(contexto, 45)).toEqual({})
    expect(acotarContexto(contexto, 200)).toEqual(contexto)
  })
  test('por defecto el tope es 4.000 bytes (el check de la tabla)', () => {
    expect(acotarContexto({ titulo: 'x' })).toEqual({ titulo: 'x' })
  })
})

describe('revisarFeedback (imagen)', () => {
  test('JPEG de 900 KB: pasa con imagen', () => {
    const r = revisarFeedback({ texto: 'hola', imagen: { bytes: jpeg(900 * 1024), mime: 'image/jpeg' } })
    expect(r.ok && r.conImagen).toBe(true)
  })
  test('exactamente 1 MB pasa', () => {
    const r = revisarFeedback({ texto: 'hola', imagen: { bytes: jpeg(TOPE_IMAGEN), mime: 'image/jpeg' } })
    expect(r.ok && r.conImagen).toBe(true)
  })
  test('bytes PNG con mime image/jpeg: no es válida', () => {
    const r = revisarFeedback({ texto: 'hola', imagen: { bytes: png(1000), mime: 'image/jpeg' } })
    expect(r).toEqual({ ok: false, mensaje: 'La captura no es válida.' })
  })
  test('mime distinto de image/jpeg: no es válida', () => {
    const r = revisarFeedback({ texto: 'hola', imagen: { bytes: jpeg(1000), mime: 'image/png' } })
    expect(r).toEqual({ ok: false, mensaje: 'La captura no es válida.' })
  })
  test('sin bytes: no es válida', () => {
    const r = revisarFeedback({ texto: 'hola', imagen: { bytes: new Uint8Array(0), mime: 'image/jpeg' } })
    expect(r).toEqual({ ok: false, mensaje: 'La captura no es válida.' })
  })
  test('1.048.577 bytes: demasiado grande, dice «1 MB»', () => {
    const r = revisarFeedback({ texto: 'hola', imagen: { bytes: jpeg(TOPE_IMAGEN + 1), mime: 'image/jpeg' } })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.mensaje).toContain('1 MB')
  })
  test('sin imagen (null o ausente): conImagen false', () => {
    const a = revisarFeedback({ texto: 'hola', imagen: null })
    const b = revisarFeedback({ texto: 'hola' })
    expect(a.ok && a.conImagen).toBe(false)
    expect(b.ok && b.conImagen).toBe(false)
  })
  test('un texto inválido se rechaza aunque la imagen sea buena', () => {
    const r = revisarFeedback({ texto: ' ', imagen: { bytes: jpeg(100), mime: 'image/jpeg' } })
    expect(r.ok).toBe(false)
  })
})

describe('esJpeg', () => {
  test('mira los tres bytes mágicos', () => {
    expect(esJpeg(jpeg(10))).toBe(true)
    expect(esJpeg(png(10))).toBe(false)
    expect(esJpeg(new Uint8Array([0xff, 0xd8]))).toBe(false)
    expect(esJpeg(new Uint8Array(0))).toBe(false)
  })
})

describe('capturasParaBorrar (30 días tras revisar)', () => {
  const fila = (id: string, over: Partial<{ imagen: string | null; estado: string; revisadoEn: string | null }>) => ({
    id,
    imagen: `u/${id}.jpg`,
    estado: 'revisado',
    revisadoEn: '2026-11-21T11:00:00Z',
    ...over,
  })

  test('revisado hace más de 30 días con imagen: se borra', () => {
    expect(capturasParaBorrar([fila('a', {})], ahora)).toEqual([{ id: 'a', imagen: 'u/a.jpg' }])
  })
  test('revisado hace menos de 30 días: se queda', () => {
    expect(capturasParaBorrar([fila('a', { revisadoEn: '2026-11-23T12:00:00Z' })], ahora)).toEqual([])
  })
  test('exactamente 30 días: ya toca', () => {
    expect(capturasParaBorrar([fila('a', { revisadoEn: '2026-11-22T12:00:00Z' })], ahora)).toHaveLength(1)
    expect(capturasParaBorrar([fila('a', { revisadoEn: '2026-11-22T12:00:01Z' })], ahora)).toHaveLength(0)
  })
  test('nuevo, por viejo que sea: no se toca', () => {
    expect(capturasParaBorrar([fila('a', { estado: 'nuevo', revisadoEn: null })], ahora)).toEqual([])
    expect(capturasParaBorrar([fila('a', { estado: 'nuevo' })], ahora)).toEqual([])
  })
  test('revisado sin imagen: no hay nada que borrar', () => {
    expect(capturasParaBorrar([fila('a', { imagen: null })], ahora)).toEqual([])
  })
  test('revisado sin fecha de revisión o con fecha inválida: no se borra', () => {
    expect(capturasParaBorrar([fila('a', { revisadoEn: null })], ahora)).toEqual([])
    expect(capturasParaBorrar([fila('a', { revisadoEn: 'ayer' })], ahora)).toEqual([])
  })
  test('mezcla: solo salen las que corresponden', () => {
    const filas = [fila('a', {}), fila('b', { estado: 'nuevo', revisadoEn: null }), fila('c', {})]
    expect(capturasParaBorrar(filas, ahora).map((f) => f.id)).toEqual(['a', 'c'])
  })
})

describe('cupo, contador y ruta', () => {
  test('quedanHoy', () => {
    expect(quedanHoy(0)).toBe(5)
    expect(quedanHoy(4)).toBe(1)
    expect(quedanHoy(5)).toBe(0)
    expect(quedanHoy(7)).toBe(0)
  })
  test('quedanHoy: el admin no tiene tope (null = sin contador ni bloqueo)', () => {
    expect(quedanHoy(9, true)).toBeNull()
    expect(quedanHoy(0, true)).toBeNull()
  })
  test('mostrarContador desde 1.800', () => {
    expect(mostrarContador(1799)).toBe(false)
    expect(mostrarContador(1800)).toBe(true)
  })
  test('rutaDeCaptura', () => {
    expect(rutaDeCaptura('u', 1)).toBe('u/1.jpg')
  })
})

describe('medidaReducida (foto agregada a mano)', () => {
  test('una foto chica queda igual', () => {
    expect(medidaReducida(800, 600)).toEqual({ ancho: 800, alto: 600 })
  })
  test('el lado mayor baja a 1600 y guarda la proporción', () => {
    expect(medidaReducida(4032, 3024)).toEqual({ ancho: 1600, alto: 1200 })
    expect(medidaReducida(3024, 4032)).toEqual({ ancho: 1200, alto: 1600 })
  })
  test('acepta otro tope de lado', () => {
    expect(medidaReducida(4000, 1000, 1000)).toEqual({ ancho: 1000, alto: 250 })
  })
  test('nunca da cero ni medidas inválidas', () => {
    expect(medidaReducida(10000, 1)).toEqual({ ancho: 1600, alto: 1 })
    expect(medidaReducida(0, 0)).toBeNull()
    expect(medidaReducida(Number.NaN, 10)).toBeNull()
  })
})
