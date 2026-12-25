import { createClient } from '@/lib/supabase/server'
import { moverDia } from '@/lib/motores/fecha'
import { estadoDelTope, totales, type FilaConsumo, type NivelTope } from '@/lib/motores/gasto-ia'
import { hoyISO } from './historial'

/**
 * El gasto de IA para el panel del admin (2026-12-25).
 *
 * Sin chequeo de permisos: la RLS de `ia_ajustes` e `ia_consumo` deja leer
 * SOLO al admin; para cualquiera otro estas funciones devuelven vacío o null.
 * Los totales se calculan al leer con `lib/motores/gasto-ia`.
 */

export type AjustesIA = {
  iaActiva: boolean
  topeSemanalUsd: number
  topeMensualUsd: number | null
  topeDiarioUsd: number | null
  consultasPorPersonaDia: number
  avisoPorcentaje: number
  actualizadoEn: string | null
}

function numeroONull(v: unknown): number | null {
  if (v === null || v === undefined) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export async function ajustesIA(): Promise<AjustesIA | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('ia_ajustes')
    .select('ia_activa, tope_semanal_usd, tope_mensual_usd, tope_diario_usd, consultas_por_persona_dia, aviso_porcentaje, updated_at')
    .maybeSingle()
  if (!data) return null
  return {
    iaActiva: data.ia_activa as boolean,
    topeSemanalUsd: numeroONull(data.tope_semanal_usd) ?? 0,
    topeMensualUsd: numeroONull(data.tope_mensual_usd),
    topeDiarioUsd: numeroONull(data.tope_diario_usd),
    consultasPorPersonaDia: data.consultas_por_persona_dia as number,
    avisoPorcentaje: data.aviso_porcentaje as number,
    actualizadoEn: (data.updated_at as string | null) ?? null,
  }
}

const PAGINA = 1000

/**
 * Las filas de consumo cuyo día (en Chile) puede caer entre `desde` y `hasta`.
 * Se pide un día de holgura a cada lado (la zona) y el motor recorta exacto.
 * Va por páginas: la API devuelve a lo más mil filas por consulta.
 */
export async function consumoEntre(desde: string, hasta: string): Promise<FilaConsumo[]> {
  const supabase = await createClient()
  const inicio = `${moverDia(desde, -1)}T00:00:00Z`
  const fin = `${moverDia(hasta, 2)}T00:00:00Z`
  const filas: FilaConsumo[] = []
  for (let pagina = 0; pagina < 200; pagina++) {
    const { data, error } = await supabase
      .from('ia_consumo')
      .select('id, created_at, costo_usd, perfil_id')
      .gte('created_at', inicio)
      .lt('created_at', fin)
      .order('id', { ascending: true })
      .range(pagina * PAGINA, pagina * PAGINA + PAGINA - 1)
    if (error || !data) break
    for (const f of data) {
      filas.push({
        creadoEn: f.created_at as string,
        costoUsd: Number(f.costo_usd) || 0,
        perfilId: (f.perfil_id as string | null) ?? null,
      })
    }
    if (data.length < PAGINA) break
  }
  return filas
}

/** Los nombres de quienes aparecen en el consumo (el admin lee todos los perfiles). */
export async function nombresDe(ids: string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>()
  if (ids.length === 0) return m
  const supabase = await createClient()
  const { data } = await supabase.from('perfiles').select('id, nombre, email').in('id', ids)
  for (const p of data ?? []) {
    m.set(p.id as string, ((p.nombre as string | null) || (p.email as string | null) || 'Sin nombre') as string)
  }
  return m
}

export type AvisoGasto = { nivel: Exclude<NivelTope, 'normal'>; porcentaje: number; iaActiva: boolean } | null

/**
 * El aviso del tope semanal para Hoy del admin: null si está bajo el
 * porcentaje de aviso (o si quien mira no es admin: la RLS no le da filas).
 */
export async function avisoDeGasto(): Promise<AvisoGasto> {
  const aj = await ajustesIA()
  if (!aj) return null
  const hoy = hoyISO()
  const filas = await consumoEntre(moverDia(hoy, -7), hoy)
  const e = estadoDelTope(totales(filas, hoy).semana, aj.topeSemanalUsd, aj.avisoPorcentaje)
  if (e.nivel === 'normal') return null
  return { nivel: e.nivel, porcentaje: e.porcentaje, iaActiva: aj.iaActiva }
}
