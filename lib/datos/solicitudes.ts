import { createClient } from '@/lib/supabase/server'

/**
 * Solicitudes que llegan por el bot de WhatsApp (2026-12-20).
 *
 * Sin chequeo de permisos: la RLS de `solicitud`, `origen_qr` y
 * `bot_conversacion` deja leer SOLO al admin; para cualquiera otro estas
 * funciones devuelven vacío. `abandonada` y los conteos se calculan al leer.
 */

export type EstadoSolicitud = 'pendiente' | 'aprobada_coro_nuevo' | 'aprobada_miembro' | 'descartada'

export type SolicitudFila = {
  id: string
  telefono: string
  nombre: string | null
  email: string | null
  rolDeclarado: string | null
  coroNombre: string | null
  parroquia: string | null
  ciudad: string | null
  integrantes: string | null
  origenCodigo: string | null
  estado: EstadoSolicitud
  resueltaEn: string | null
  coroId: string | null
  invitacionId: string | null
  nota: string | null
  creadaEn: string
}

export type SolicitudDetalle = SolicitudFila & {
  /** `respuestas.como_llego` de la conversación; puede venir como `revisar:<crudo>`. */
  comoLlego: string | null
  /** Último mensaje de la persona (`bot_conversacion.updated_at`): abre la ventana de 24 h de WhatsApp. */
  ultimoMensajeEn: string | null
  /** Cuándo se le avisó por WhatsApp que fue descartada; null si no se le avisó. */
  avisoDescarteEn: string | null
}

const COLUMNAS =
  'id, telefono, nombre, email, rol_declarado, coro_nombre, parroquia, ciudad, integrantes, origen_codigo, estado, resuelta_en, coro_id, invitacion_id, nota, created_at'

function aFila(f: Record<string, unknown>): SolicitudFila {
  return {
    id: f.id as string,
    telefono: f.telefono as string,
    nombre: (f.nombre as string | null) ?? null,
    email: (f.email as string | null) ?? null,
    rolDeclarado: (f.rol_declarado as string | null) ?? null,
    coroNombre: (f.coro_nombre as string | null) ?? null,
    parroquia: (f.parroquia as string | null) ?? null,
    ciudad: (f.ciudad as string | null) ?? null,
    integrantes: (f.integrantes as string | null) ?? null,
    origenCodigo: (f.origen_codigo as string | null) ?? null,
    estado: f.estado as EstadoSolicitud,
    resueltaEn: (f.resuelta_en as string | null) ?? null,
    coroId: (f.coro_id as string | null) ?? null,
    invitacionId: (f.invitacion_id as string | null) ?? null,
    nota: (f.nota as string | null) ?? null,
    creadaEn: f.created_at as string,
  }
}

/** La bandeja: pendientes (las más viejas esperan más: primero) o resueltas (recientes primero). */
export async function solicitudes(
  estado: 'pendientes' | 'resueltas'
): Promise<SolicitudFila[]> {
  const supabase = await createClient()
  const base = supabase.from('solicitud').select(COLUMNAS)
  const { data, error } =
    estado === 'pendientes'
      ? await base.eq('estado', 'pendiente').order('created_at', { ascending: true })
      : await base.neq('estado', 'pendiente').order('resuelta_en', { ascending: false, nullsFirst: false })
  if (error) throw error
  return (data ?? []).map(aFila)
}

export async function solicitud(id: string): Promise<SolicitudDetalle | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('solicitud')
    .select(`${COLUMNAS}, conversacion_id, aviso_descarte_en`)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!data) return null

  let comoLlego: string | null = null
  let ultimoMensajeEn: string | null = null
  const conversacionId = (data as Record<string, unknown>).conversacion_id as string | null
  if (conversacionId) {
    const { data: conv, error: e2 } = await supabase
      .from('bot_conversacion')
      .select('respuestas, updated_at')
      .eq('id', conversacionId)
      .maybeSingle()
    if (e2) throw e2
    const valor = (conv?.respuestas as Record<string, unknown> | null | undefined)?.como_llego
    comoLlego = typeof valor === 'string' ? valor : null
    ultimoMensajeEn = (conv?.updated_at as string | undefined) ?? null
  }

  const avisoDescarteEn = ((data as Record<string, unknown>).aviso_descarte_en as string | null) ?? null
  return { ...aFila(data as Record<string, unknown>), comoLlego, ultimoMensajeEn, avisoDescarteEn }
}

export async function contarPendientes(): Promise<number> {
  const supabase = await createClient()
  const { count, error } = await supabase
    .from('solicitud')
    .select('id', { count: 'exact', head: true })
    .eq('estado', 'pendiente')
  if (error) throw error
  return count ?? 0
}

export type OrigenFila = {
  id: string
  codigo: string
  nombre: string
  activo: boolean
  creadaEn: string
  /** Conversaciones iniciadas con este origen, contadas al leer. */
  conversaciones: number
}

export async function origenes(): Promise<OrigenFila[]> {
  const supabase = await createClient()
  const [lista, convs] = await Promise.all([
    supabase.from('origen_qr').select('id, codigo, nombre, activo, created_at').order('created_at', { ascending: false }),
    supabase.from('bot_conversacion').select('origen_codigo').not('origen_codigo', 'is', null),
  ])
  if (lista.error) throw lista.error
  if (convs.error) throw convs.error

  const cuenta = new Map<string, number>()
  for (const c of convs.data ?? []) {
    const k = c.origen_codigo as string
    cuenta.set(k, (cuenta.get(k) ?? 0) + 1)
  }

  return (lista.data ?? []).map((o) => ({
    id: o.id as string,
    codigo: o.codigo as string,
    nombre: o.nombre as string,
    activo: o.activo as boolean,
    creadaEn: o.created_at as string,
    conversaciones: cuenta.get(o.codigo as string) ?? 0,
  }))
}
