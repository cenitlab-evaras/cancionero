import { createClient } from '@/lib/supabase/server'
import { programaPublico, type FilaPublica } from '@/lib/motores/cancionero'

/**
 * El enlace público de un cancionero (`/c/[token]`), sin sesión.
 *
 * Lee por la función `cancionero_publico` (security definer): devuelve el
 * programa y la letra —ya sin acordes— solo de los cantos con «letra pública»
 * y no archivados, sin ids ni nombres de personas. La RLS de `cantos` sigue
 * cerrada a anónimos. `programaPublico` vuelve a filtrar como defensa extra.
 */

const FORMA_TOKEN = /^[A-Za-z0-9_-]{22,}$/

type Respuesta = {
  titulo: string
  cantos: { titulo: string; rotulo: string | null; letra_publica: boolean; archivado: boolean; letra: string | null }[]
}

export async function cancioneroPublico(
  token: string
): Promise<{ titulo: string; programa: ReturnType<typeof programaPublico> } | null> {
  // Un token mal formado ni siquiera llega a la base.
  if (!FORMA_TOKEN.test(token)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('cancionero_publico', { p_token: token })
  if (error || !data) return null
  const r = data as Respuesta
  const filas: FilaPublica[] = (r.cantos ?? []).map((c) => ({
    titulo: c.titulo,
    rotulo: c.rotulo,
    letraPublica: c.letra_publica,
    archivado: c.archivado,
    letra: c.letra,
  }))
  return { titulo: r.titulo, programa: programaPublico(filas) }
}
