/**
 * Los comentarios con captura (2026-12-22): lo que se valida antes de guardar
 * y lo que se purga después. La interfaz dice «comentario»; el código, `feedback`.
 *
 * Motor puro: sin Supabase, sin red y sin reloj (el «ahora» entra como
 * parámetro). La RLS y el `check` de la tabla vuelven a decidir; esto existe
 * para devolver un mensaje claro y para no confiar en el `Content-Type` que
 * declara el navegador.
 */

export const BUCKET_FEEDBACK = 'feedback'
export const TOPE_TEXTO = 2000
export const TOPE_IMAGEN = 1_048_576
export const TOPE_DIARIO = 5
export const DIAS_CAPTURA_REVISADA = 30
/** Desde este largo el formulario muestra el contador de caracteres. */
export const AVISO_CONTADOR = 1800

const TOPE_RUTA = 500
const TOPE_CADENA_CONTEXTO = 120
/** El `check` de la tabla: `octet_length(contexto::text) <= 4000`. */
export const TOPE_CONTEXTO_BYTES = 4000
const DIA_MS = 24 * 60 * 60 * 1000

export type TipoFeedback = 'falla' | 'idea'

export type Contexto = {
  pantalla?: string
  titulo?: string
  misa?: string
  tono?: string
  letra?: number
  acordes?: boolean
  tema?: string
  ancho?: number
  alto?: number
  navegador?: string
  version?: string
  /**
   * 2026-12-25 · «Reportar un error» de la lectura: el id del canto, para que
   * la bandeja lleve directo a él. Solo un uuid: con él se arma un enlace.
   */
  canto?: string
}

export type Revision =
  | { ok: true; texto: string; tipo: TipoFeedback | null; ruta: string | null; contexto: Contexto; conImagen: boolean }
  | { ok: false; mensaje: string }

const CLAVES_TEXTO = ['pantalla', 'titulo', 'misa', 'tono', 'tema', 'navegador', 'version'] as const
const CLAVES_NUMERO = ['letra', 'ancho', 'alto'] as const

/** ¿Empieza con la firma de un JPEG (`FF D8 FF`)? El tipo declarado no basta. */
export function esJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

/** El lado mayor de una foto agregada a mano: legible y bajo 1 MB en JPEG. */
export const LADO_IMAGEN = 1600

/**
 * La medida a la que se achica una foto agregada a mano: el lado mayor queda
 * en `lado` como máximo, con la misma proporción y nunca en cero. Una foto ya
 * chica no se agranda. `null` si la medida no sirve (la imagen no se leyó).
 */
export function medidaReducida(
  ancho: number,
  alto: number,
  lado: number = LADO_IMAGEN,
): { ancho: number; alto: number } | null {
  if (!Number.isFinite(ancho) || !Number.isFinite(alto) || ancho <= 0 || alto <= 0) return null
  const escala = Math.min(1, lado / Math.max(ancho, alto))
  return {
    ancho: Math.max(1, Math.round(ancho * escala)),
    alto: Math.max(1, Math.round(alto * escala)),
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Control (C0, DEL y C1): en un JSON de Postgres cada uno ocupa hasta 6 bytes. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/
const CONTROL_G = /[\u0000-\u001f\u007f-\u009f]/g
/** Mitades de emoji sin su pareja: Postgres rechaza el jsonb que las lleva. */
const SUSTITUTO_SUELTO = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g

/** Corta por caracteres (códigos Unicode), no por unidades UTF-16: no parte un emoji. */
function cortar(texto: string, tope: number): string {
  return Array.from(texto.replace(SUSTITUTO_SUELTO, '')).slice(0, tope).join('')
}

function rutaInterna(ruta: unknown): string | null {
  if (typeof ruta !== 'string') return null
  // Un solo «/» al inicio: ni «//host» (esquema relativo) ni «https:…».
  if (!ruta.startsWith('/') || ruta.startsWith('//')) return null
  // Los navegadores leen «\» como «/» y descartan tab y saltos de línea:
  // «/\evil.com» o «/<TAB>/evil.com» se resuelven como «//evil.com».
  if (ruta.includes('\\') || CONTROL.test(ruta)) return null
  return cortar(ruta, TOPE_RUTA)
}

function contextoConocido(contexto: unknown): Contexto {
  if (typeof contexto !== 'object' || contexto === null || Array.isArray(contexto)) return {}
  const entrada = contexto as Record<string, unknown>
  const salida: Contexto = {}
  for (const clave of CLAVES_TEXTO) {
    const valor = entrada[clave]
    if (typeof valor === 'string') salida[clave] = cortar(valor.replace(CONTROL_G, ''), TOPE_CADENA_CONTEXTO)
  }
  for (const clave of CLAVES_NUMERO) {
    const valor = entrada[clave]
    if (typeof valor === 'number' && Number.isFinite(valor)) salida[clave] = valor
  }
  if (typeof entrada.acordes === 'boolean') salida.acordes = entrada.acordes
  if (typeof entrada.canto === 'string' && UUID.test(entrada.canto)) salida.canto = entrada.canto.toLowerCase()
  return acotarContexto(salida)
}

/**
 * Última red: si el contexto pasa el tope de la columna (bytes UTF-8 de su
 * JSON), se descarta entero. Un contexto de más no debe hacer fallar el envío.
 */
export function acotarContexto(contexto: Contexto, tope: number = TOPE_CONTEXTO_BYTES): Contexto {
  return new TextEncoder().encode(JSON.stringify(contexto)).length > tope ? {} : contexto
}

export function revisarFeedback(e: {
  texto: unknown
  tipo?: unknown
  ruta?: unknown
  contexto?: unknown
  imagen?: { bytes: Uint8Array; mime: string } | null
}): Revision {
  const texto = typeof e.texto === 'string' ? e.texto.trim() : ''
  if (texto.length === 0) return { ok: false, mensaje: 'Cuéntanos qué pasó o qué te gustaría.' }
  if (texto.length > TOPE_TEXTO) {
    return { ok: false, mensaje: 'El comentario puede tener hasta 2.000 caracteres.' }
  }

  if (e.imagen) {
    const { bytes, mime } = e.imagen
    if (bytes.length > TOPE_IMAGEN) {
      return { ok: false, mensaje: 'La captura pesa más de 1 MB.' }
    }
    if (mime !== 'image/jpeg' || !esJpeg(bytes)) {
      return { ok: false, mensaje: 'La captura no es válida.' }
    }
  }

  return {
    ok: true,
    texto,
    tipo: e.tipo === 'falla' || e.tipo === 'idea' ? e.tipo : null,
    ruta: rutaInterna(e.ruta),
    contexto: contextoConocido(e.contexto),
    conImagen: Boolean(e.imagen),
  }
}

/** Dónde vive la captura en el bucket: la carpeta es el autor (la RLS de Storage lo exige). */
export function rutaDeCaptura(autorId: string, ahoraMs: number): string {
  return `${autorId}/${ahoraMs}.jpg`
}

/**
 * Las capturas que ya cumplieron su plazo: comentarios `revisado` con imagen
 * cuya revisión fue hace 30 días o más. Los `nuevo` no se tocan nunca. Una
 * fecha ausente o ilegible tampoco: ante la duda, la captura se queda.
 */
export function capturasParaBorrar(
  filas: { id: string; imagen: string | null; estado: string; revisadoEn: string | null }[],
  ahora: Date
): { id: string; imagen: string }[] {
  const salida: { id: string; imagen: string }[] = []
  for (const fila of filas) {
    if (fila.estado !== 'revisado' || !fila.imagen || !fila.revisadoEn) continue
    const revisado = Date.parse(fila.revisadoEn)
    if (Number.isNaN(revisado)) continue
    if (ahora.getTime() - revisado >= DIAS_CAPTURA_REVISADA * DIA_MS) {
      salida.push({ id: fila.id, imagen: fila.imagen })
    }
  }
  return salida
}

/** Cuántos comentarios le quedan hoy a quien ya envió `enviadosHoy`. */
/** Cuántos le quedan hoy; `null` para el admin, que no tiene tope (2026-12-25). */
export function quedanHoy(enviadosHoy: number, sinTope = false): number | null {
  if (sinTope) return null
  return Math.max(0, TOPE_DIARIO - enviadosHoy)
}

export function mostrarContador(largo: number): boolean {
  return largo >= AVISO_CONTADOR
}
