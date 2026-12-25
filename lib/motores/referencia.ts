/**
 * El enlace de audio o video de referencia de un canto (2026-12-25,
 * docs/superpowers/specs/2026-12-25-lectura-acordesweb-design.md §2).
 *
 * Solo un enlace (decisión del dueño): nada se sube ni se guarda como archivo.
 * Lo pega quien dirige al editar el canto y se guarda en `cantos.referencia_url`.
 * En la lectura, un YouTube se incrusta (desde youtube-nocookie, sin cookies
 * hasta que se reproduce); cualquier otro se abre fuera.
 *
 * Motor puro: sin red ni DOM (la clase `URL` es del lenguaje). La acción del
 * formulario valida con esto y el `check` de la columna vuelve a acotar.
 */

export const TOPE_REFERENCIA = 500

export type ValidacionReferencia = { ok: true; url: string | null } | { ok: false; mensaje: string }

export type Referencia =
  | { tipo: 'youtube'; url: string; embed: string }
  | { tipo: 'enlace'; url: string; sitio: string }

const NO_SIRVE = 'Pega un enlace que empiece con https://'
const ESPACIO_O_CONTROL = /[\s\u0000-\u001f\u007f]/
const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/
const HOSTS_YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'])
const HOSTS_NOCOOKIE = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com'])

/**
 * Valida lo que se pegó en el formulario. Vacío es «sin enlace» (`url: null`,
 * se borra). Solo https, sin usuario ni clave, con un dominio de verdad, sin
 * espacios y hasta 500 caracteres.
 */
export function validarReferencia(valor: unknown): ValidacionReferencia {
  if (valor === null || valor === undefined) return { ok: true, url: null }
  if (typeof valor !== 'string') return { ok: false, mensaje: NO_SIRVE }
  const texto = valor.trim()
  if (texto === '') return { ok: true, url: null }
  if (texto.length > TOPE_REFERENCIA) {
    return { ok: false, mensaje: `El enlace puede tener hasta ${TOPE_REFERENCIA} caracteres.` }
  }
  if (ESPACIO_O_CONTROL.test(texto) || !texto.toLowerCase().startsWith('https://')) {
    return { ok: false, mensaje: NO_SIRVE }
  }
  let url: URL
  try {
    url = new URL(texto)
  } catch {
    return { ok: false, mensaje: NO_SIRVE }
  }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) {
    return { ok: false, mensaje: NO_SIRVE }
  }
  return { ok: true, url: texto }
}

/** «90», «1m30s», «1h2m3s» → segundos; null si no se entiende o es 0. */
function segundos(valor: string | null): number | null {
  if (!valor) return null
  if (/^\d+s?$/.test(valor)) return Number.parseInt(valor, 10) || null
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(valor)
  if (!m || !m[0]) return null
  const total = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
  return total || null
}

/** El id del video de un enlace de YouTube, o null si no lo trae. */
function idDeYoutube(url: URL): string | null {
  const host = url.hostname.toLowerCase()
  const partes = url.pathname.split('/').filter(Boolean)
  let id: string | null = null
  if (host === 'youtu.be') id = partes[0] ?? null
  else if (HOSTS_NOCOOKIE.has(host)) id = partes[0] === 'embed' ? (partes[1] ?? null) : null
  else if (HOSTS_YOUTUBE.has(host)) {
    if (partes[0] === 'watch') id = url.searchParams.get('v')
    else if (['shorts', 'embed', 'live'].includes(partes[0] ?? '')) id = partes[1] ?? null
  }
  return id && ID_YOUTUBE.test(id) ? id : null
}

const SITIOS: [RegExp, string][] = [
  [/(^|\.)spotify\.com$/, 'Spotify'],
  [/(^|\.)soundcloud\.com$/, 'SoundCloud'],
  [/^music\.apple\.com$/, 'Apple Music'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'YouTube'],
]

/** Cómo se nombra el sitio en el botón: «Spotify», o el dominio sin «www.». */
function sitioDe(host: string): string {
  for (const [patron, nombre] of SITIOS) if (patron.test(host)) return nombre
  return host.replace(/^www\./, '')
}

/**
 * Qué hacer con el enlace en la lectura: incrustar un video de YouTube (con su
 * segundo de inicio, si lo trae) o abrirlo fuera. null si no hay enlace o no
 * pasa la validación (un dato viejo o escrito a mano en la base).
 */
export function analizarReferencia(valor: string | null): Referencia | null {
  const validacion = validarReferencia(valor)
  if (!validacion.ok || !validacion.url) return null
  const url = new URL(validacion.url)
  const id = idDeYoutube(url)
  if (id) {
    const inicio = segundos(url.searchParams.get('t') ?? url.searchParams.get('start'))
    return {
      tipo: 'youtube',
      url: validacion.url,
      embed: `https://www.youtube-nocookie.com/embed/${id}${inicio ? `?start=${inicio}` : ''}`,
    }
  }
  return { tipo: 'enlace', url: validacion.url, sitio: sitioDe(url.hostname.toLowerCase()) }
}
