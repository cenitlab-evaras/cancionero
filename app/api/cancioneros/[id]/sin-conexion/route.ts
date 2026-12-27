import { obtenerSesion } from '@/lib/sesion'
import { obtenerCancionero } from '@/lib/datos/cancioneros'
import { preferenciasDelPerfil } from '@/lib/datos/repertorio'
import { createClient } from '@/lib/supabase/server'
import { armarCancioneroSinConexion } from '@/lib/motores/cancionero'
import { tonoEnLaMisa } from '@/lib/motores/tono-en-la-misa'
import { tamanoDeLectura } from '@/lib/motores/tamano-letra'

/**
 * El paquete de un cancionero para leerlo sin señal (2026-12-25).
 *
 * Con la sesión de quien lo abre: la RLS decide si puede leerlo (dueño, o
 * compartido con el coro o por nombre) y qué cantos salen. El enlace público
 * no pasa por aquí: no se guarda sin conexión.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesion()
  if (!sesion || !sesion.sujeto.aprobado) return Response.json({ error: 'sin sesión' }, { status: 401 })

  const { id } = await params
  const cancionero = await obtenerCancionero(id, sesion.usuarioId)
  if (!cancionero) return Response.json({ error: 'sin acceso' }, { status: 404 })

  const ids = [...new Set(cancionero.cantos.map((c) => c.cantoId))]
  const supabase = await createClient()
  const [{ data: cantos, error }, { data: personales }, perfil] = await Promise.all([
    ids.length ? supabase.from('cantos').select('id, cifrado').in('id', ids) : Promise.resolve({ data: [], error: null }),
    ids.length
      ? supabase.from('preferencias_lectura').select('canto_id, transposicion').in('canto_id', ids)
      : Promise.resolve({ data: [] }),
    preferenciasDelPerfil(),
  ])
  if (error) return Response.json({ error: 'no pudimos leer los cantos' }, { status: 500 })

  const cifrados = new Map((cantos ?? []).map((c) => [c.id as string, c.cifrado as string]))
  const propias = new Map((personales ?? []).map((p) => [p.canto_id as string, p.transposicion as number]))

  const paquete = armarCancioneroSinConexion({
    cancioneroId: cancionero.id,
    titulo: cancionero.titulo,
    ahora: new Date().toISOString(),
    mostrarAcordes: perfil.mostrarAcordes,
    latina: perfil.herramientas.includes('notacion_latina'),
    tamanoLetra: tamanoDeLectura(sesion.nivel, perfil.tamanoLetra, perfil.tamanoElegido),
    cantos: cancionero.cantos
      .filter((f) => cifrados.has(f.cantoId))
      .map((f) => ({
        filaId: f.id,
        titulo: f.titulo,
        rotulo: f.rotulo,
        cifrado: cifrados.get(f.cantoId)!,
        tonalidadOriginal: f.tonalidadOriginal,
        // La misma regla que la lectura: manda el tono fijado de la fila.
        transposicion: tonoEnLaMisa(f.transposicion, propias.get(f.cantoId) ?? 0).semitonos,
      })),
  })

  return Response.json(paquete, { headers: { 'Cache-Control': 'private, no-store' } })
}
