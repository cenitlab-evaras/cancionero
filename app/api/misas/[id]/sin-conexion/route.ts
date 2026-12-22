import { obtenerSesion } from '@/lib/sesion'
import { obtenerMisa } from '@/lib/datos/misas'
import { preferenciasDelPerfil } from '@/lib/datos/repertorio'
import { hoyISO } from '@/lib/datos/historial'
import { createClient } from '@/lib/supabase/server'
import { armarMisaSinConexion, esMisaParaGuardar } from '@/lib/motores/sin-conexion'
import { tamanoDeLectura } from '@/lib/motores/tamano-letra'

/**
 * El paquete de la misa para leerla sin señal (piloto, P17 del grilling).
 *
 * Lo pide la página de la misa en segundo plano, con la sesión de quien la
 * abre: la RLS decide qué cantos salen, igual que en pantalla. Solo la misa de
 * hoy o de una fecha que viene; las pasadas no hacen falta en la iglesia.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesion()
  if (!sesion || !sesion.sujeto.aprobado) return Response.json({ error: 'sin sesión' }, { status: 401 })

  const { id } = await params
  const misa = await obtenerMisa(id)
  if (!misa) return Response.json({ error: 'sin acceso' }, { status: 404 })
  if (!esMisaParaGuardar(misa.fecha, hoyISO())) return new Response(null, { status: 204 })

  const ids = [...new Set(misa.cantos.map((c) => c.cantoId))]
  const supabase = await createClient()
  // Dos consultas para toda la misa, no una por canto.
  const [{ data: cantos, error }, { data: personales }, perfil] = await Promise.all([
    supabase.from('cantos').select('id, cifrado').in('id', ids),
    // La RLS deja ver solo las preferencias propias.
    supabase.from('preferencias_lectura').select('canto_id, transposicion').in('canto_id', ids),
    preferenciasDelPerfil(),
  ])
  if (error) return Response.json({ error: 'no pudimos leer los cantos' }, { status: 500 })

  const paquete = armarMisaSinConexion({
    misa: { ...misa, fecha: misa.fecha },
    cifrados: new Map((cantos ?? []).map((c) => [c.id as string, c.cifrado as string])),
    personales: new Map((personales ?? []).map((p) => [p.canto_id as string, p.transposicion as number])),
    mostrarAcordes: perfil.mostrarAcordes,
    latina: perfil.herramientas.includes('notacion_latina'),
    tamanoLetra: tamanoDeLectura(sesion.nivel, perfil.tamanoLetra, perfil.tamanoElegido),
    ahora: new Date().toISOString(),
  })

  return Response.json(paquete, { headers: { 'Cache-Control': 'private, no-store' } })
}
