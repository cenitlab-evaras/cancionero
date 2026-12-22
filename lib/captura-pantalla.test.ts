import { afterEach, describe, expect, test, vi } from 'vitest'
import { TOPE_IMAGEN } from './motores/feedback'
import { capturarPantalla, contextoDeLaPantalla, navegadorCorto } from './captura-pantalla'

// Vitest corre en `node`: el navegador se finge con lo mínimo y se restaura.
const originales = new Map<string, PropertyDescriptor | undefined>()

function fingir(clave: 'window' | 'document' | 'navigator', valor: unknown) {
  if (!originales.has(clave)) originales.set(clave, Object.getOwnPropertyDescriptor(globalThis, clave))
  Object.defineProperty(globalThis, clave, { value: valor, configurable: true, writable: true })
}

afterEach(() => {
  for (const [clave, descriptor] of originales) {
    if (descriptor) Object.defineProperty(globalThis, clave, descriptor)
    else delete (globalThis as Record<string, unknown>)[clave]
  }
  originales.clear()
  vi.unstubAllEnvs()
})

const UA_SAFARI_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const UA_CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const UA_CHROME_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'
const UA_SAFARI_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'

function fingirPantalla(
  userAgent: string,
  extra: { atributos?: Record<string, string>; main?: boolean; scrollY?: number; fondo?: string } = {}
) {
  const clases = new Set<string>()
  const atributos = extra.atributos ?? {}
  const elemento = {
    getAttribute: (nombre: string) => atributos[nombre] ?? null,
  }
  fingir('window', {
    innerWidth: 390,
    innerHeight: 844,
    scrollX: 0,
    scrollY: extra.scrollY ?? 120,
    getComputedStyle: () => ({ backgroundColor: extra.fondo ?? 'rgb(20, 17, 13)' }),
    location: { pathname: '/repertorio/abc', search: '?tono=G' },
  })
  fingir('navigator', { userAgent })
  fingir('document', {
    body: { ...elemento, nombre: 'body' },
    documentElement: { dataset: { tema: 'claro' }, classList: {
      add: (c: string) => clases.add(c),
      remove: (c: string) => clases.delete(c),
      contains: (c: string) => clases.has(c),
    } },
    querySelector: (selector: string) => (selector === 'main' && extra.main !== false ? elemento : null),
  })
  return clases
}

const blobJpeg = (bytes = 10) => new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })

describe('capturarPantalla', () => {
  test('si toBlob lanza, devuelve null y quita la clase que tapa', async () => {
    const clases = fingirPantalla(UA_CHROME_ANDROID)
    const toBlob = vi.fn().mockRejectedValue(new Error('boom'))
    expect(await capturarPantalla({ cargar: async () => ({ toBlob }) })).toBeNull()
    expect(clases.has('captura-tapando')).toBe(false)
  })

  test('si la librería no carga, devuelve null', async () => {
    fingirPantalla(UA_CHROME_ANDROID)
    const cargar = async () => {
      throw new Error('sin red')
    }
    expect(await capturarPantalla({ cargar })).toBeNull()
  })

  test('si no hay navegador (sin window), devuelve null sin lanzar', async () => {
    const toBlob = vi.fn()
    expect(await capturarPantalla({ cargar: async () => ({ toBlob }) })).toBeNull()
  })

  test('un blob vacío o nulo es null', async () => {
    fingirPantalla(UA_CHROME_ANDROID)
    expect(await capturarPantalla({ cargar: async () => ({ toBlob: async () => new Blob([]) }) })).toBeNull()
    expect(await capturarPantalla({ cargar: async () => ({ toBlob: async () => null }) })).toBeNull()
  })

  test('devuelve un File image/jpeg y pide lo acordado a toBlob', async () => {
    const clases = fingirPantalla(UA_CHROME_ANDROID)
    let claseDuranteLaCaptura = false
    const toBlob = vi.fn(async () => {
      claseDuranteLaCaptura = clases.has('captura-tapando')
      return blobJpeg()
    })
    const archivo = await capturarPantalla({ cargar: async () => ({ toBlob }) })
    expect(archivo).toBeInstanceOf(File)
    expect(archivo?.type).toBe('image/jpeg')
    expect(archivo?.size).toBe(10)
    expect(toBlob).toHaveBeenCalledTimes(1)
    expect(claseDuranteLaCaptura).toBe(true)
    expect(clases.has('captura-tapando')).toBe(false)

    const [nodo, opciones] = toBlob.mock.calls[0] as unknown as [unknown, Record<string, unknown>]
    expect(nodo).toBe(document.body)
    expect(opciones).toMatchObject({
      width: 390,
      height: 844,
      pixelRatio: 1,
      type: 'image/jpeg',
      quality: 0.8,
      // Se corre con márgenes, no con transform: así lo `fixed` y lo `sticky`
      // quedan donde se veían (un transform los ataría al body desplazado).
      style: { marginTop: '-120px', marginLeft: '0px', height: 'auto' },
      backgroundColor: 'rgb(20, 17, 13)',
    })
    expect(typeof opciones.imagePlaceholder).toBe('string')
  })

  test('con scroll negativo (rebote de iOS) el desplazamiento sigue siendo válido', async () => {
    fingirPantalla(UA_SAFARI_IOS, { scrollY: -8 })
    const toBlob = vi.fn(async () => blobJpeg())
    await capturarPantalla({ cargar: async () => ({ toBlob }) })
    const opciones = (toBlob.mock.calls[0] as unknown as [unknown, { style: Record<string, string> }])[1]
    expect(opciones.style.marginTop).toBe('8px')
    expect(opciones.style.transform).toBeUndefined()
  })

  test('sin getComputedStyle no pasa backgroundColor y la captura sigue', async () => {
    fingirPantalla(UA_CHROME_ANDROID)
    ;(window as unknown as { getComputedStyle?: unknown }).getComputedStyle = undefined
    const toBlob = vi.fn(async () => blobJpeg())
    expect(await capturarPantalla({ cargar: async () => ({ toBlob }) })).toBeInstanceOf(File)
    expect((toBlob.mock.calls[0] as unknown as [unknown, { backgroundColor?: string }])[1].backgroundColor).toBeUndefined()
  })

  test('el filtro deja fuera diálogos, menús, el velo y lo marcado, y deja el resto', async () => {
    fingirPantalla(UA_CHROME_ANDROID)
    const toBlob = vi.fn(async () => blobJpeg())
    await capturarPantalla({ cargar: async () => ({ toBlob }) })
    const { filter } = (toBlob.mock.calls[0] as unknown as [unknown, { filter: (n: unknown) => boolean }])[1]
    const coincide = (selectores: string[]) => ({ matches: (s: string) => selectores.some((x) => s.includes(x)) })
    expect(filter(coincide(['[data-captura="no"]']))).toBe(false)
    expect(filter(coincide(['[role="dialog"]']))).toBe(false)
    expect(filter(coincide(['[role="menu"]']))).toBe(false)
    expect(filter(coincide([]))).toBe(true)
    // Los nodos de texto no tienen `matches`: pasan.
    expect(filter({})).toBe(true)
  })

  test('en Safari llama dos veces a toBlob y se queda con la segunda', async () => {
    fingirPantalla(UA_SAFARI_IOS)
    const toBlob = vi.fn().mockResolvedValueOnce(blobJpeg(3)).mockResolvedValueOnce(blobJpeg(7))
    const archivo = await capturarPantalla({ cargar: async () => ({ toBlob }) })
    expect(toBlob).toHaveBeenCalledTimes(2)
    expect(archivo?.size).toBe(7)
  })

  test('en Chrome iOS (WebKit) también son dos llamadas', async () => {
    fingirPantalla(UA_CHROME_IOS)
    const toBlob = vi.fn(async () => blobJpeg())
    await capturarPantalla({ cargar: async () => ({ toBlob }) })
    expect(toBlob).toHaveBeenCalledTimes(2)
  })

  test('si pasa de 1 MB reintenta con quality 0.6', async () => {
    fingirPantalla(UA_CHROME_ANDROID)
    const toBlob = vi
      .fn()
      .mockResolvedValueOnce(blobJpeg(TOPE_IMAGEN + 1))
      .mockResolvedValueOnce(blobJpeg(500))
    const archivo = await capturarPantalla({ cargar: async () => ({ toBlob }) })
    expect(toBlob).toHaveBeenCalledTimes(2)
    expect((toBlob.mock.calls[1] as unknown as [unknown, { quality: number }])[1].quality).toBe(0.6)
    expect(archivo?.size).toBe(500)
  })

  test('si con 0.6 sigue pasando de 1 MB, es null', async () => {
    fingirPantalla(UA_CHROME_ANDROID)
    const toBlob = vi.fn(async () => blobJpeg(TOPE_IMAGEN + 1))
    expect(await capturarPantalla({ cargar: async () => ({ toBlob }) })).toBeNull()
    expect(toBlob).toHaveBeenCalledTimes(2)
  })

  test('un blob que no es JPEG (el navegador cayó a PNG) es null', async () => {
    fingirPantalla(UA_CHROME_ANDROID)
    const toBlob = async () => new Blob([new Uint8Array(10)], { type: 'image/png' })
    expect(await capturarPantalla({ cargar: async () => ({ toBlob }) })).toBeNull()
  })
})

describe('navegadorCorto', () => {
  test.each([
    [UA_SAFARI_IOS, 'Safari iOS 18'],
    [UA_CHROME_ANDROID, 'Chrome 131 Android'],
    [UA_CHROME_IOS, 'Chrome 131 iOS'],
    [UA_SAFARI_MAC, 'Safari 17'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', 'Firefox 133'],
    ['algo raro', 'Otro'],
  ])('%s', (ua, esperado) => {
    expect(navegadorCorto(ua)).toBe(esperado)
  })
})

describe('contextoDeLaPantalla', () => {
  test('junta ruta, tema, viewport y los data-feedback del main', () => {
    fingirPantalla(UA_SAFARI_IOS, {
      atributos: {
        'data-feedback-titulo': 'Pescador de hombres',
        'data-feedback-misa': 'Domingo XXXIV',
        'data-feedback-tono': 'G',
        'data-feedback-letra': '3',
        'data-feedback-acordes': 'false',
      },
    })
    expect(contextoDeLaPantalla()).toEqual({
      pantalla: '/repertorio/abc?tono=G',
      titulo: 'Pescador de hombres',
      misa: 'Domingo XXXIV',
      tono: 'G',
      letra: 3,
      acordes: false,
      tema: 'claro',
      ancho: 390,
      alto: 844,
      navegador: 'Safari iOS 18',
    })
  })

  test('sin <main> lee el <body>; sin atributos solo trae lo del entorno', () => {
    fingirPantalla(UA_CHROME_ANDROID, { main: false, atributos: { 'data-feedback-acordes': 'true' } })
    const contexto = contextoDeLaPantalla()
    expect(contexto.acordes).toBe(true)
    expect(contexto.titulo).toBeUndefined()
    expect(contexto.version).toBeUndefined()
    expect('letra' in contexto).toBe(false)
  })

  test('una letra que no es número se ignora', () => {
    fingirPantalla(UA_CHROME_ANDROID, { atributos: { 'data-feedback-letra': 'grande' } })
    expect('letra' in contextoDeLaPantalla()).toBe(false)
  })

  test('version solo si NEXT_PUBLIC_VERSION existe', () => {
    fingirPantalla(UA_CHROME_ANDROID)
    vi.stubEnv('NEXT_PUBLIC_VERSION', '8079051')
    expect(contextoDeLaPantalla().version).toBe('8079051')
  })

  test('sin navegador devuelve {} sin lanzar', () => {
    expect(contextoDeLaPantalla()).toEqual({})
  })
})
