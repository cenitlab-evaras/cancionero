import { createClient } from '@/lib/supabase/server'

/**
 * Enlaces públicos de canto y misa (2026-12-27, plan de mejora, paso 2).
 *
 * Lo público pasa por `canto_publico` y `misa_publica` (security definer):
 * letra y acordes, sin ids ni nombres de personas. La tabla
 * `enlaces_publicos` solo la lee el director (RLS), así que `enlaceDe…`
 * devuelve null para cualquier otro.
 */

const FORMA_TOKEN = /^[A-Za-z0-9_-]{22,}$/

export type CantoPublico = {
  titulo: string
  autor: string | null
  tonalidad: string | null
  cejilla: number | null
  cifrado: string
}

export type CantoDeMisaPublica = {
  momento: string
  titulo: string
  tonalidad: string | null
  cejilla: number | null
  /** El tono que fijó el director para esta fila, en semitonos; null = el original. */
  transposicion: number | null
  /** Null si el canto está archivado: se nombra pero no se muestra. */
  cifrado: string | null
}

export type MisaPublica = {
  nombre: string
  fecha: string | null
  lugar: string | null
  cantos: CantoDeMisaPublica[]
}

export async function cantoPublico(token: string): Promise<CantoPublico | null> {
  // Un token mal formado ni siquiera llega a la base.
  if (!FORMA_TOKEN.test(token)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('canto_publico', { p_token: token })
  if (error || !data) return null
  return data as CantoPublico
}

export async function misaPublica(token: string): Promise<MisaPublica | null> {
  if (!FORMA_TOKEN.test(token)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('misa_publica', { p_token: token })
  if (error || !data) return null
  const m = data as MisaPublica
  return { ...m, cantos: m.cantos ?? [] }
}

/** El token vivo de un canto o una misa; null si no hay o si quien pide no es su director. */
export async function enlaceDe(tipo: 'canto' | 'misa', id: string): Promise<string | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('enlaces_publicos')
    .select('token')
    .eq(tipo === 'canto' ? 'canto_id' : 'misa_id', id)
    .maybeSingle()
  return (data?.token as string | undefined) ?? null
}
