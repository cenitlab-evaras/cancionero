import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { obtenerSesion } from '@/lib/sesion'
import { BUCKET_FEEDBACK, capturasParaBorrar, type Contexto } from '@/lib/motores/feedback'

/**
 * Los comentarios con captura (2026-12-22): lo que lee quien comenta y la
 * bandeja del admin. La RLS de `feedback` deja ver lo propio a cada uno y todo
 * al admin; aquí no se repite como filtro, solo se evita consultar de balde.
 *
 * CLIENTE ADMIN — una excepción aprobada, solo en el servidor
 * (docs/superpowers/specs/2026-12-22-feedback-design.md):
 *   · `purgarCapturasRevisadas` borra del bucket `feedback` las capturas de los
 *     comentarios revisados hace 30 días o más, y deja `imagen = null`. La RLS
 *     no da delete de Storage a nadie, a propósito: esta es la única vía.
 *   (La otra excepción de esta función, deshacer una subida huérfana, vive en
 *   `app/feedback/acciones.ts`.)
 */

export type FeedbackFila = {
  id: string
  autorNombre: string | null
  autorRol: string | null
  coroNombre: string | null
  tipo: 'falla' | 'idea' | null
  texto: string
  ruta: string | null
  contexto: Contexto
  imagenUrl: string | null
  estado: 'nuevo' | 'revisado'
  revisadoEn: string | null
  creadoEn: string
}

const SEGUNDOS_URL = 3600
/** Tope de la bandeja: el coro es chico y el tope diario es 5 por persona. */
const LIMITE = 200

const COLUMNAS =
  'id, tipo, texto, ruta, contexto, imagen, estado, revisado_en, created_at, perfiles(nombre, rol, coro_acceso(created_at, coros(nombre)))'

type FilaCruda = Record<string, unknown>

async function esAdmin(): Promise<boolean> {
  const sesion = await obtenerSesion()
  return !!sesion && sesion.sujeto.rol === 'admin' && sesion.sujeto.aprobado
}

/** Una relación «a uno» puede llegar como objeto o como arreglo de uno. */
function uno<T>(valor: unknown): T | null {
  if (Array.isArray(valor)) return (valor[0] as T | undefined) ?? null
  return (valor as T | null) ?? null
}

function nombreDelCoro(perfil: { coro_acceso?: unknown } | null): string | null {
  const accesos = (Array.isArray(perfil?.coro_acceso) ? perfil.coro_acceso : []) as {
    created_at: string | null
    coros: unknown
  }[]
  // El «coro activo» de otra persona no se sabe: se usa el primero al que entró,
  // el mismo que `obtenerSesion` elige cuando no hay cookie.
  const primero = [...accesos].sort((a, b) =>
    String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))
  )[0]
  return uno<{ nombre: string }>(primero?.coros)?.nombre ?? null
}

/** Firma las capturas de la lista en UNA llamada. Si falla, las filas salen sin imagen. */
async function firmar(
  supabase: Awaited<ReturnType<typeof createClient>>,
  rutas: string[]
): Promise<Map<string, string>> {
  const urls = new Map<string, string>()
  if (rutas.length === 0) return urls
  const { data, error } = await supabase.storage
    .from(BUCKET_FEEDBACK)
    .createSignedUrls(rutas, SEGUNDOS_URL)
  if (error) {
    console.error('feedback: no se pudieron firmar las capturas', error.message)
    return urls
  }
  for (const f of data ?? []) {
    if (f.path && f.signedUrl && !f.error) urls.set(f.path, f.signedUrl)
  }
  return urls
}

async function aFilas(
  supabase: Awaited<ReturnType<typeof createClient>>,
  crudas: FilaCruda[]
): Promise<FeedbackFila[]> {
  const urls = await firmar(
    supabase,
    crudas.map((f) => f.imagen as string | null).filter((r): r is string => !!r)
  )
  return crudas.map((f) => {
    const perfil = uno<{ nombre: string | null; rol: string | null; coro_acceso?: unknown }>(f.perfiles)
    return {
      id: f.id as string,
      autorNombre: perfil?.nombre ?? null,
      autorRol: perfil?.rol ?? null,
      coroNombre: nombreDelCoro(perfil),
      tipo: (f.tipo as 'falla' | 'idea' | null) ?? null,
      texto: f.texto as string,
      ruta: (f.ruta as string | null) ?? null,
      contexto: ((f.contexto as Contexto | null) ?? {}) as Contexto,
      imagenUrl: f.imagen ? (urls.get(f.imagen as string) ?? null) : null,
      estado: f.estado as 'nuevo' | 'revisado',
      revisadoEn: (f.revisado_en as string | null) ?? null,
      creadoEn: f.created_at as string,
    }
  })
}

/** Los comentarios de quien tiene la sesión (más nuevos primero). */
export async function misFeedback(): Promise<FeedbackFila[]> {
  const sesion = await obtenerSesion()
  if (!sesion) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('feedback')
    .select(COLUMNAS)
    .eq('autor_id', sesion.usuarioId)
    .order('created_at', { ascending: false })
    .limit(LIMITE)
  if (error) throw error
  return aFilas(supabase, (data ?? []) as FilaCruda[])
}

/** La bandeja del admin: los de un estado, y cuántos hay de cada uno. Vacío para cualquier otro. */
export async function feedbackRecibidos(
  estado: 'nuevo' | 'revisado'
): Promise<{ filas: FeedbackFila[]; nuevos: number; revisados: number }> {
  if (!(await esAdmin())) return { filas: [], nuevos: 0, revisados: 0 }
  const supabase = await createClient()
  const contar = (e: 'nuevo' | 'revisado') =>
    supabase.from('feedback').select('id', { count: 'exact', head: true }).eq('estado', e)

  const [lista, nuevos, revisados] = await Promise.all([
    supabase
      .from('feedback')
      .select(COLUMNAS)
      .eq('estado', estado)
      // Pendientes: los más viejos esperan más, van primero. Revisados: los últimos revisados.
      .order(estado === 'nuevo' ? 'created_at' : 'revisado_en', {
        ascending: estado === 'nuevo',
        nullsFirst: false,
      })
      .limit(LIMITE),
    contar('nuevo'),
    contar('revisado'),
  ])
  if (lista.error) throw lista.error
  if (nuevos.error) throw nuevos.error
  if (revisados.error) throw revisados.error

  return {
    filas: await aFilas(supabase, (lista.data ?? []) as FilaCruda[]),
    nuevos: nuevos.count ?? 0,
    revisados: revisados.count ?? 0,
  }
}

/** Cuántos comentarios esperan revisión; 0 si no es admin (el menú lo llama en cada pantalla). */
export async function contarNuevos(): Promise<number> {
  if (!(await esAdmin())) return 0
  const supabase = await createClient()
  const { count, error } = await supabase
    .from('feedback')
    .select('id', { count: 'exact', head: true })
    .eq('estado', 'nuevo')
  if (error) {
    console.error('feedback: no se pudo contar los nuevos', error.message)
    return 0
  }
  return count ?? 0
}

/**
 * Borra las capturas de los comentarios revisados hace 30 días o más. SOLO
 * SERVIDOR, sin sesión de por medio (cliente admin: ver el comentario de arriba).
 * Los `nuevo` no se tocan. Nunca lanza: un fallo de Storage o de la base se
 * registra y la bandeja sigue. Si el borrado del bucket falla, no se pone
 * `imagen = null`: la próxima pasada lo reintenta.
 */
export async function purgarCapturasRevisadas(ahora: Date): Promise<void> {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from('feedback')
      .select('id, imagen, estado, revisado_en')
      .eq('estado', 'revisado')
      .not('imagen', 'is', null)
    if (error) throw error

    const vencidas = capturasParaBorrar(
      (data ?? []).map((f) => ({
        id: f.id as string,
        imagen: f.imagen as string | null,
        estado: f.estado as string,
        revisadoEn: f.revisado_en as string | null,
      })),
      ahora
    )
    if (vencidas.length === 0) return

    const { error: errorBucket } = await admin.storage
      .from(BUCKET_FEEDBACK)
      .remove(vencidas.map((v) => v.imagen))
    if (errorBucket) throw errorBucket

    const { error: errorFilas } = await admin
      .from('feedback')
      .update({ imagen: null })
      .in('id', vencidas.map((v) => v.id))
    if (errorFilas) throw errorFilas
  } catch (e) {
    console.error('feedback: no se pudieron purgar las capturas revisadas', e)
  }
}
