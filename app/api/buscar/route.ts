import { obtenerSesion } from '@/lib/sesion'
import { buscarCantos } from '@/lib/datos/repertorio'

/** Lo que el buscador de Hoy muestra: hasta 5 cantos (spec del dueño, 2026-12-25). */
const LIMITE = 5
/** Nadie busca un título más largo; corta el abuso sin molestar a nadie. */
const MAX_LARGO = 80

/**
 * GET /api/buscar?q=… — los cantos que coinciden mientras se escribe en el
 * buscador de Hoy.
 *
 * Con la sesión de quien pregunta: el portón `aprobado` y el coro activo como
 * en cualquier página, y la RLS decide qué filas salen (`buscarCantos`). No se
 * manda el repertorio al cliente: solo los pocos que coinciden.
 */
export async function GET(request: Request) {
  const sesion = await obtenerSesion()
  if (!sesion || !sesion.sujeto.aprobado) return Response.json({ error: 'sin sesión' }, { status: 401 })
  const coro = sesion.coroActivo
  if (!coro) return Response.json({ cantos: [] })

  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, MAX_LARGO)
  if (!q) return Response.json({ cantos: [] })

  try {
    const encontrados = await buscarCantos(coro.id, q, LIMITE)
    const cantos = encontrados.map((c) => ({
      id: c.id,
      titulo: c.titulo,
      momento: c.momento,
      tonalidad: c.tonalidadOriginal,
    }))
    return Response.json({ cantos }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    console.error('[api/buscar]', e instanceof Error ? e.message : e)
    return Response.json({ error: 'no pudimos buscar' }, { status: 500 })
  }
}
