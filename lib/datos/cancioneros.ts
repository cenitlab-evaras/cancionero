import { createClient } from '@/lib/supabase/server'

/**
 * Lecturas de los cancioneros personales
 * (docs/superpowers/specs/2026-12-25-cancioneros-personales-design.md).
 *
 * Todo con el cliente de servidor y la sesión de quien mira: la RLS decide qué
 * cancioneros salen (los propios, los compartidos con el coro y los
 * compartidos por nombre, y en los tres casos solo si sigue en el coro).
 */

export type CancioneroResumen = {
  id: string
  titulo: string
  cantidad: number
  compartidoCoro: boolean
  enlaceActivo: boolean
  esMio: boolean
  /** Nombre de quien lo armó (solo en los ajenos; en los míos, null). */
  dueno: string | null
}

type FilaResumen = {
  id: string
  titulo: string
  perfil_id: string
  compartido_coro: boolean
  token_publico: string | null
  updated_at: string
  cancionero_cantos: { count: number }[] | null
  perfiles: { nombre: string | null; email: string | null } | null
}

/**
 * Los cancioneros que puedo leer en el coro activo, en tres grupos. Uno
 * compartido con el coro Y conmigo por nombre sale solo en «Compartidos
 * conmigo» (es más personal).
 */
export async function cancionerosParaMi(
  usuarioId: string,
  coroId: string
): Promise<{ mios: CancioneroResumen[]; delCoro: CancioneroResumen[]; conmigo: CancioneroResumen[] }> {
  const supabase = await createClient()
  const [{ data, error }, { data: compartidos }] = await Promise.all([
    supabase
      .from('cancioneros')
      .select('id, titulo, perfil_id, compartido_coro, token_publico, updated_at, cancionero_cantos(count), perfiles!cancioneros_perfil_id_fkey(nombre, email)')
      .eq('coro_id', coroId)
      .order('updated_at', { ascending: false }),
    supabase.from('cancionero_compartido').select('cancionero_id').eq('perfil_id', usuarioId),
  ])
  if (error) throw error

  const conmigoIds = new Set((compartidos ?? []).map((c) => c.cancionero_id as string))
  const mios: CancioneroResumen[] = []
  const delCoro: CancioneroResumen[] = []
  const conmigo: CancioneroResumen[] = []

  for (const f of (data ?? []) as unknown as FilaResumen[]) {
    const esMio = f.perfil_id === usuarioId
    const resumen: CancioneroResumen = {
      id: f.id,
      titulo: f.titulo,
      cantidad: f.cancionero_cantos?.[0]?.count ?? 0,
      compartidoCoro: f.compartido_coro,
      // El token no sale de esta función: solo si hay uno.
      enlaceActivo: esMio && f.token_publico !== null,
      esMio,
      dueno: esMio ? null : nombreVisible(f.perfiles),
    }
    if (esMio) mios.push(resumen)
    else if (conmigoIds.has(f.id)) conmigo.push(resumen)
    else if (f.compartido_coro) delCoro.push(resumen)
  }
  return { mios, delCoro, conmigo }
}

export type FilaDeCancionero = {
  id: string
  cantoId: string
  titulo: string
  orden: number
  transposicion: number | null
  rotulo: string | null
  archivado: boolean
  tonalidadOriginal: string | null
}

export type CancioneroCompleto = {
  id: string
  titulo: string
  perfilId: string
  coroId: string
  compartidoCoro: boolean
  /** Solo lo ve el dueño (la columna no se manda a nadie más). */
  tokenPublico: string | null
  dueno: string | null
  cantos: FilaDeCancionero[]
  /** Con quién lo compartió por nombre (solo lo ve el dueño). */
  compartidoCon: { perfilId: string; nombre: string | null }[]
}

type FilaCompleta = {
  id: string
  titulo: string
  perfil_id: string
  coro_id: string
  compartido_coro: boolean
  token_publico: string | null
  perfiles: { nombre: string | null; email: string | null } | null
  cancionero_cantos:
    | {
        id: string
        canto_id: string
        orden: number
        transposicion: number | null
        rotulo: string | null
        cantos: { titulo: string; estado: string; tonalidad_original: string | null } | null
      }[]
    | null
}

/** Un cancionero con sus cantos en orden, o null si la RLS no lo deja leer. */
export async function obtenerCancionero(id: string, usuarioId?: string): Promise<CancioneroCompleto | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cancioneros')
    .select(
      'id, titulo, perfil_id, coro_id, compartido_coro, token_publico, perfiles!cancioneros_perfil_id_fkey(nombre, email), cancionero_cantos(id, canto_id, orden, transposicion, rotulo, cantos(titulo, estado, tonalidad_original))'
    )
    .eq('id', id)
    .maybeSingle()
  if (error) {
    // Un id que no es uuid llega como error de sintaxis: es «no existe».
    if (error.code === '22P02') return null
    throw error
  }
  if (!data) return null
  const f = data as unknown as FilaCompleta
  const esMio = usuarioId !== undefined && f.perfil_id === usuarioId

  let compartidoCon: CancioneroCompleto['compartidoCon'] = []
  if (esMio) {
    const { data: filas } = await supabase
      .from('cancionero_compartido')
      .select('perfil_id, perfiles(nombre, email)')
      .eq('cancionero_id', id)
    compartidoCon = ((filas ?? []) as unknown as { perfil_id: string; perfiles: FilaCompleta['perfiles'] }[]).map((c) => ({
      perfilId: c.perfil_id,
      nombre: nombreVisible(c.perfiles),
    }))
  }

  return {
    id: f.id,
    titulo: f.titulo,
    perfilId: f.perfil_id,
    coroId: f.coro_id,
    compartidoCoro: f.compartido_coro,
    // El token es del dueño: a quien lo recibe compartido no se le muestra.
    tokenPublico: esMio ? f.token_publico : null,
    dueno: esMio ? null : nombreVisible(f.perfiles),
    cantos: (f.cancionero_cantos ?? [])
      .map((c) => ({
        id: c.id,
        cantoId: c.canto_id,
        titulo: c.cantos?.titulo ?? '(canto no disponible)',
        orden: c.orden,
        transposicion: c.transposicion,
        rotulo: c.rotulo,
        archivado: c.cantos?.estado === 'archivado',
        tonalidadOriginal: c.cantos?.tonalidad_original ?? null,
      }))
      .sort((a, b) => a.orden - b.orden),
    compartidoCon,
  }
}

/**
 * Con quién puedo compartir este cancionero por nombre: los del mismo coro,
 * menos yo. Lo resuelve `miembros_para_compartir` (solo responde al dueño).
 */
export async function miembrosParaCompartir(cancioneroId: string): Promise<{ perfilId: string; nombre: string | null }[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('miembros_para_compartir', { p_cancionero: cancioneroId })
  if (error) return []
  return ((data ?? []) as { perfil_id: string; nombre: string | null }[]).map((m) => ({
    perfilId: m.perfil_id,
    nombre: m.nombre,
  }))
}

/** Mis cancioneros del coro activo, para «Agregar a un cancionero» desde la lectura de un canto. */
export async function misCancionerosParaAgregar(
  usuarioId: string,
  coroId: string,
  cantoId: string
): Promise<{ id: string; titulo: string; yaEsta: boolean }[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('cancioneros')
    .select('id, titulo, cancionero_cantos(canto_id)')
    .eq('perfil_id', usuarioId)
    .eq('coro_id', coroId)
    .order('updated_at', { ascending: false })
  return ((data ?? []) as unknown as { id: string; titulo: string; cancionero_cantos: { canto_id: string }[] | null }[]).map(
    (c) => ({
      id: c.id,
      titulo: c.titulo,
      yaEsta: (c.cancionero_cantos ?? []).some((k) => k.canto_id === cantoId),
    })
  )
}

function nombreVisible(p: { nombre: string | null; email: string | null } | null): string | null {
  const nombre = p?.nombre?.trim()
  if (nombre) return nombre
  // Sin nombre: la parte del correo antes de la arroba, nunca el correo entero.
  return p?.email ? p.email.split('@')[0] : null
}

export type CantoParaAgregar = { id: string; titulo: string; autor: string | null; numero: number | null }

/** Los cantos del coro que se pueden agregar a un cancionero (sin los archivados). */
export async function cantosParaCancionero(coroId: string): Promise<CantoParaAgregar[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cantos')
    .select('id, titulo, fuente_numero, autores(nombre)')
    .eq('coro_id', coroId)
    .neq('estado', 'archivado')
    .order('titulo')
  if (error) throw error
  return ((data ?? []) as unknown as { id: string; titulo: string; fuente_numero: number | null; autores: { nombre: string } | null }[]).map(
    (c) => ({ id: c.id, titulo: c.titulo, autor: c.autores?.nombre ?? null, numero: c.fuente_numero })
  )
}

/** Si el canto muestra su letra en los enlaces públicos (la marca del director). */
export async function letraPublicaDe(cantoId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase.from('cantos').select('letra_publica').eq('id', cantoId).maybeSingle()
  return (data as { letra_publica?: boolean } | null)?.letra_publica === true
}
