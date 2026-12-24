import { createClient } from '@/lib/supabase/server'
import { estadoDeQr, type EstadoQr } from '@/lib/motores/invitacion-qr'

/** Los QR de invitación del coro, para la lista del director. La RLS recorta. */
export type QrDeLista = { id: string; nombre: string; estado: EstadoQr; usadaEn: string | null; creadaEn: string }

export async function qrsDelCoro(coroId: string, ahora = new Date()): Promise<QrDeLista[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('invitacion_qr')
    .select('id, nombre, expira_en, usada_en, anulada_en, created_at')
    .eq('coro_id', coroId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data ?? []).map((q) => ({
    id: q.id as string,
    nombre: q.nombre as string,
    usadaEn: q.usada_en as string | null,
    creadaEn: q.created_at as string,
    estado: estadoDeQr({ expiraEn: q.expira_en, usadaEn: q.usada_en, anuladaEn: q.anulada_en }, ahora),
  }))
}
