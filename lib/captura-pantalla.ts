/**
 * La captura automática de los comentarios (2026-12-22): al abrir la hoja se
 * fotografía la pantalla donde estaba la persona. Solo corre en el navegador.
 *
 * Nada de esto puede romper el flujo: `capturarPantalla` nunca lanza (cualquier
 * fallo es `null` y el comentario sigue sin imagen). El servidor vuelve a
 * validar todo con `revisarFeedback`; aquí solo se junta lo razonable.
 */
import { TOPE_IMAGEN, medidaReducida, type Contexto } from './motores/feedback'

type OpcionesDeImagen = {
  width: number
  height: number
  pixelRatio: number
  type: string
  quality: number
  style: Record<string, string>
  filter: (nodo: unknown) => boolean
  imagePlaceholder: string
  backgroundColor?: string
}

type Cargador = () => Promise<{
  toBlob: (nodo: HTMLElement, opciones?: OpcionesDeImagen) => Promise<Blob | null>
}>

/** Clase de `<html>` que tapa los `[data-privado]` (CSS en `globals.css`). */
const CLASE_TAPANDO = 'captura-tapando'

/** Lo que no sale en la foto: lo marcado, los diálogos, los menús y el velo. */
const EXCLUIDOS = ['[data-captura="no"]', '[role="dialog"]', '[role="menu"]']

/** GIF de 1×1 transparente: lo que se pinta si una imagen no se puede bajar. */
const PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

function filtro(nodo: unknown): boolean {
  // Los nodos de texto no tienen `matches`: entran siempre.
  const elemento = nodo as { matches?: (selector: string) => boolean }
  if (typeof elemento.matches !== 'function') return true
  return !EXCLUIDOS.some((selector) => elemento.matches!(selector))
}

/**
 * ¿Motor WebKit? Safari y también todo navegador de iOS (CriOS, FxiOS…), que
 * por dentro son WebKit. Chrome, Chromium, Edge, Opera y Android no.
 */
function esSafari(ua: string): boolean {
  if (/iPhone|iPad|iPod/.test(ua)) return true
  return /Safari/.test(ua) && !/Chrome|Chromium|Android|Edg|OPR/.test(ua)
}

/** Etiqueta corta del navegador para el contexto: «Safari iOS 18», «Chrome 131 Android». */
export function navegadorCorto(ua: string): string {
  const ios = /iPhone|iPad|iPod/.test(ua)
  const android = /Android/.test(ua)
  const so = ios ? ' iOS' : android ? ' Android' : ''
  const version = (re: RegExp) => ua.match(re)?.[1]

  const cromo = version(/(?:CriOS|Chrome)\/(\d+)/)
  const zorro = version(/(?:FxiOS|Firefox)\/(\d+)/)
  const borde = version(/(?:EdgiOS|EdgA|Edg)\/(\d+)/)
  const opera = version(/(?:OPiOS|OPR)\/(\d+)/)

  if (borde) return `Edge ${borde}${so}`
  if (opera) return `Opera ${opera}${so}`
  if (zorro) return `Firefox ${zorro}${so}`
  if (cromo) return `Chrome ${cromo}${so}`
  if (/Safari/.test(ua)) {
    const v = version(/Version\/(\d+)/) ?? version(/OS (\d+)_/)
    return v ? `Safari${so} ${v}` : `Safari${so}`
  }
  return 'Otro'
}

function colorDeFondo(): string | undefined {
  try {
    return window.getComputedStyle(document.body).backgroundColor || undefined
  } catch {
    return undefined
  }
}

/**
 * Fotografía lo que se ve en pantalla (el viewport, no la página entera) como
 * JPEG. `null` si algo falla o la imagen no cabe en 1 MB.
 */
export async function capturarPantalla(opciones: { cargar?: Cargador } = {}): Promise<File | null> {
  const cargar: Cargador = opciones.cargar ?? (() => import('html-to-image'))
  let html: HTMLElement | null = null
  try {
    html = document.documentElement
    const { toBlob } = await cargar()
    const safari = esSafari(navigator.userAgent)

    html.classList.add(CLASE_TAPANDO)

    const generar = async (quality: number): Promise<Blob | null> => {
      const opcionesDeImagen: OpcionesDeImagen = {
        width: window.innerWidth,
        height: window.innerHeight,
        pixelRatio: 1,
        type: 'image/jpeg',
        quality,
        // El documento se desplaza: se corre la copia para que la foto sea lo
        // visible. Con márgenes y no con `transform`: un transform en el body
        // ataría la barra `fixed` de abajo al body corrido (salía a mitad de
        // pantalla o no salía), y la cinta y la barra `sticky` de la lectura
        // quedaban en su lugar del flujo. Con el margen, la copia se pinta
        // como un documento desplazado: lo fijo y lo pegado quedan donde se
        // veían. El alto vuelve a `auto` (html-to-image lo fija al de la
        // pantalla): con un body de 740 px, lo `sticky` de abajo no pasaba de
        // su borde, que con el margen quedaba arriba.
        style: {
          marginTop: `${-window.scrollY}px`,
          marginLeft: `${-window.scrollX}px`,
          height: 'auto',
        },
        filter: filtro,
        imagePlaceholder: PIXEL,
        // El JPEG no tiene transparencia: sin fondo, lo transparente sale negro.
        backgroundColor: colorDeFondo(),
      }
      // En Safari la primera pasada suele dejar tipografías e imágenes en blanco:
      // la segunda ya las tiene en caché.
      if (safari) await toBlob(document.body, opcionesDeImagen)
      return toBlob(document.body, opcionesDeImagen)
    }

    let blob = await generar(0.8)
    if (blob && blob.size > TOPE_IMAGEN) blob = await generar(0.6)
    if (!blob || blob.size === 0 || blob.size > TOPE_IMAGEN) return null
    // Si el navegador no supo hacer JPEG y devolvió otra cosa, el servidor la rechazaría.
    if (blob.type && blob.type !== 'image/jpeg') return null

    return new File([blob], 'captura.jpg', { type: 'image/jpeg' })
  } catch {
    return null
  } finally {
    try {
      html?.classList.remove(CLASE_TAPANDO)
    } catch {
      // Nada que hacer: el flujo no depende de esto.
    }
  }
}

function numero(valor: string | null | undefined): number | undefined {
  if (valor === null || valor === undefined || valor.trim() === '') return undefined
  const n = Number(valor)
  return Number.isFinite(n) ? n : undefined
}

/**
 * Lo que sabemos de la pantalla: dónde estaba la persona, con qué tema y qué
 * tamaño. Los `data-feedback-*` los ponen las pantallas de lectura y ensayo en
 * su `<main>`; sin ellos, solo viaja lo del entorno.
 */
export function contextoDeLaPantalla(): Contexto {
  const contexto: Contexto = {}
  if (typeof window === 'undefined' || typeof document === 'undefined') return contexto

  contexto.pantalla = window.location.pathname + window.location.search
  const tema = document.documentElement.dataset?.tema
  if (tema) contexto.tema = tema
  contexto.ancho = window.innerWidth
  contexto.alto = window.innerHeight
  if (typeof navigator !== 'undefined') contexto.navegador = navegadorCorto(navigator.userAgent)

  const fuente = document.querySelector('main') ?? document.body
  const leer = (nombre: string) => fuente?.getAttribute(nombre) ?? undefined
  const titulo = leer('data-feedback-titulo')
  if (titulo) contexto.titulo = titulo
  const misa = leer('data-feedback-misa')
  if (misa) contexto.misa = misa
  const tono = leer('data-feedback-tono')
  if (tono) contexto.tono = tono
  const letra = numero(leer('data-feedback-letra'))
  if (letra !== undefined) contexto.letra = letra
  const acordes = leer('data-feedback-acordes')
  if (acordes === 'true') contexto.acordes = true
  else if (acordes === 'false') contexto.acordes = false

  // Next solo reemplaza la referencia literal a `process.env.NEXT_PUBLIC_*`.
  const version = process.env.NEXT_PUBLIC_VERSION
  if (version) contexto.version = version

  return contexto
}

/** Lee una imagen elegida a mano. `createImageBitmap` respeta la orientación EXIF. */
async function leerImagen(archivo: File): Promise<{ fuente: CanvasImageSource; ancho: number; alto: number; soltar: () => void }> {
  try {
    const bitmap = await createImageBitmap(archivo)
    return { fuente: bitmap, ancho: bitmap.width, alto: bitmap.height, soltar: () => bitmap.close() }
  } catch {
    // Safari viejo o un formato que createImageBitmap no lee: probar con <img>.
    const url = URL.createObjectURL(archivo)
    const img = new Image()
    img.src = url
    try {
      await img.decode()
    } catch (e) {
      URL.revokeObjectURL(url)
      throw e
    }
    return { fuente: img, ancho: img.naturalWidth, alto: img.naturalHeight, soltar: () => URL.revokeObjectURL(url) }
  }
}

function aJpeg(lienzo: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolver) => lienzo.toBlob(resolver, 'image/jpeg', quality))
}

/**
 * Convierte una foto agregada a mano (galería o cámara) en el JPEG que acepta
 * el servidor: lado mayor de 1600 px como máximo y bajo 1 MB. `null` si no se
 * pudo leer o no cabe ni achicada.
 */
export async function prepararImagen(archivo: File): Promise<File | null> {
  let imagen: Awaited<ReturnType<typeof leerImagen>> | null = null
  try {
    imagen = await leerImagen(archivo)
    for (const [lado, quality] of [
      [1600, 0.8],
      [1600, 0.6],
      [1200, 0.6],
    ] as const) {
      const medida = medidaReducida(imagen.ancho, imagen.alto, lado)
      if (!medida) return null
      const lienzo = document.createElement('canvas')
      lienzo.width = medida.ancho
      lienzo.height = medida.alto
      const ctx = lienzo.getContext('2d')
      if (!ctx) return null
      // El JPEG no tiene transparencia: lo transparente de un PNG saldría negro.
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, medida.ancho, medida.alto)
      ctx.drawImage(imagen.fuente, 0, 0, medida.ancho, medida.alto)
      const blob = await aJpeg(lienzo, quality)
      if (blob && blob.size > 0 && blob.size <= TOPE_IMAGEN && blob.type === 'image/jpeg') {
        return new File([blob], 'imagen.jpg', { type: 'image/jpeg' })
      }
    }
    return null
  } catch {
    return null
  } finally {
    imagen?.soltar()
  }
}
