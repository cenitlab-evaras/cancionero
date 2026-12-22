/**
 * Un mensaje de WhatsApp reenviado al bot → la respuesta (spec
 * 2026-12-20-qr-bot-solicitudes §3).
 *
 * Solo para el servidor: escribe con el cliente ADMIN (salta la RLS), y la
 * ruta `app/api/bot/whatsapp/route.ts` lo llama recién después de validar la
 * firma HMAC. El guion lo decide el motor puro `lib/motores/bot-perfil.ts`;
 * aquí solo se lee y se guarda el estado.
 *
 * Concurrencia: dos mensajes seguidos del mismo teléfono pueden llegar a la
 * vez. Cada uno lee la conversación en su propia llamada y guarda con un
 * update condicionado a `ultimo_id_externo` (el mensaje que produjo el estado
 * leído). Si otro mensaje guardó antes, se vuelve a leer y a avanzar: cada
 * mensaje avanza exactamente un paso.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { GUION } from './guion'
import { avanzar, estadoInicial, preguntaDe, type Campo, type EstadoBot, type Respuestas } from '../motores/bot-perfil'
import { extraerOrigen } from '../motores/bot-enlace'
import { sinConversacion } from '../motores/aviso-descarte'
import { parametroPlantilla } from '../motores/parametro-plantilla'

export const EntradaBot = z.object({
  /** E.164 sin `+`, tal como llega de Meta. */
  telefono: z.string().regex(/^\d{8,15}$/),
  nombrePerfil: z.string().trim().max(100).nullable(),
  texto: z.string().max(4096).nullable(),
  tipo: z.string().min(1).max(40),
  idExterno: z.string().min(1).max(256),
  ocurridoEn: z.string().max(64).nullable(),
})

export type Entrada = z.infer<typeof EntradaBot>

export type AvisoDueno = {
  nombre: string
  rol: string
  coro: string
  ciudad: string
  integrantes: string
  origen: string
  enlace: string
}

export type Salida = { responder: string[]; avisarDueno?: AvisoDueno; terminado?: boolean }

export type Ctx = { ahora: Date; nombreDueno: string; siteUrl: string }

export const SOLO_TEXTO = 'Por ahora solo leo texto 🙂'

/** Intentos de guardar antes de rendirse si otros mensajes ganan la carrera. */
const MAX_INTENTOS = 4
const PREFIJO_REVISAR = 'revisar:'
const VIOLACION_UNICA = '23505'

type FilaConversacion = {
  id: string
  telefono: string
  origen_codigo: string | null
  respuestas: Respuestas
  paso: string
  reintentos: number
  nombre_perfil: string | null
  ultimo_id_externo: string | null
  updated_at: string
}

const COLUMNAS_CONV =
  'id, telefono, origen_codigo, respuestas, paso, reintentos, nombre_perfil, ultimo_id_externo, updated_at'

/** Días sin actividad tras los que una conversación cuenta como abandonada (igual que el desvío de crm-mj). */
export const DIAS_INACTIVIDAD = 7
const MS_INACTIVIDAD = DIAS_INACTIVIDAD * 24 * 60 * 60 * 1000

function dormida(conv: FilaConversacion, ahora: Date): boolean {
  return ahora.getTime() - new Date(conv.updated_at).getTime() > MS_INACTIVIDAD
}

/** Choque entre dos mensajes simultáneos: se vuelve a leer y a intentar. */
class Carrera extends Error {}

export async function procesarMensaje(db: SupabaseClient, m: Entrada, ctx: Ctx): Promise<Salida> {
  // 1. Idempotencia: Meta reintenta los webhooks.
  const { error: errorId } = await db.from('bot_mensaje_procesado').insert({ id_externo: m.idExterno })
  if (errorId) {
    if (errorId.code === VIOLACION_UNICA) return { responder: [] }
    throw new Error(`bot_mensaje_procesado: ${errorId.message}`)
  }

  try {
    for (let intento = 0; intento < MAX_INTENTOS; intento++) {
      try {
        return await procesarUnaVez(db, m, ctx)
      } catch (e) {
        if (!(e instanceof Carrera)) throw e
      }
    }
    throw new Error('bot: demasiados mensajes simultáneos del mismo teléfono')
  } catch (e) {
    // Sin procesar: se libera el id para que el reintento de Meta lo procese.
    await db.from('bot_mensaje_procesado').delete().eq('id_externo', m.idExterno)
    throw e
  }
}

async function procesarUnaVez(db: SupabaseClient, m: Entrada, ctx: Ctx): Promise<Salida> {
  const texto = m.tipo === 'text' ? (m.texto ?? '').trim() : ''
  const esTexto = texto !== ''

  // 2. La conversación en curso se lee en ESTA llamada (nunca de un caché).
  const conv = await conversacionEnCurso(db, m.telefono)

  if (!conv) {
    // `terminado` también acá: crm-mj vuelve a cerrar el desvío con su gracia
    // de 24 h, igual que al terminar el guion.
    const que = sinConversacion(
      await ultimaSolicitud(db, m.telefono),
      esTexto && extraerOrigen(texto) !== null,
      ctx.ahora,
    )
    if (que === 'ya-tenemos') return { responder: [GUION.yaTenemos], terminado: true }
    if (que === 'tras-descarte') return { responder: [GUION.trasDescarte], terminado: true }
    return iniciar(db, m, ctx, esTexto ? texto : '')
  }

  // Conversación dormida (> 7 días) y vuelve a escanear un QR: se cierra sin
  // solicitud y se empieza de cero. Sin código, se retoma donde quedó.
  if (esTexto && extraerOrigen(texto) !== null && dormida(conv, ctx.ahora)) {
    await guardar(db, conv, m, ctx, {
      paso: conv.paso,
      respuestas: conv.respuestas ?? {},
      reintentos: conv.reintentos,
      estado: 'terminada',
    })
    return iniciar(db, m, ctx, texto)
  }

  const origen = await origenActivo(db, conv.origen_codigo)
  const estado: EstadoBot = {
    paso: conv.paso as EstadoBot['paso'],
    respuestas: conv.respuestas ?? {},
    reintentos: conv.reintentos,
  }
  const ctxMotor = { nombrePerfil: conv.nombre_perfil, origen: origen?.codigo ?? null, nombreDueno: ctx.nombreDueno }

  if (!esTexto) {
    return { responder: [SOLO_TEXTO, preguntaDe(estado, ctxMotor)] }
  }

  const r = avanzar(estado, texto, ctxMotor)

  if (!r.terminado) {
    await guardar(db, conv, m, ctx, {
      paso: r.estado.paso,
      respuestas: r.estado.respuestas,
      reintentos: r.estado.reintentos,
    })
    return { responder: r.responder }
  }

  // Terminó: la solicitud PRIMERO y recién después la conversación `terminada`.
  // Si algo falla entre los dos, la conversación sigue en curso y el próximo
  // intento encuentra la solicitud ya creada (no la duplica).
  const solicitudId = await crearSolicitud(db, conv, r.estado.respuestas)
  await guardar(db, conv, m, ctx, {
    paso: 'fin',
    respuestas: r.estado.respuestas,
    reintentos: 0,
    estado: 'terminada',
  })

  return {
    responder: r.responder,
    terminado: true,
    avisarDueno: resumen(r.estado.respuestas, origen?.nombre ?? null, solicitudId, ctx.siteUrl),
  }
}

async function conversacionEnCurso(db: SupabaseClient, telefono: string): Promise<FilaConversacion | null> {
  const { data, error } = await db
    .from('bot_conversacion')
    .select(COLUMNAS_CONV)
    .eq('telefono', telefono)
    .eq('estado', 'en_curso')
    .maybeSingle()
  if (error) throw new Error(`bot_conversacion: ${error.message}`)
  return (data as FilaConversacion | null) ?? null
}

/**
 * La solicitud que dejó la última conversación terminada del teléfono (o null).
 * Qué hacer con ella lo decide el motor `sinConversacion`.
 */
async function ultimaSolicitud(
  db: SupabaseClient,
  telefono: string,
): Promise<{ estado: string; resueltaEn: string | null } | null> {
  const { data: ultima, error } = await db
    .from('bot_conversacion')
    .select('id')
    .eq('telefono', telefono)
    .eq('estado', 'terminada')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`bot_conversacion: ${error.message}`)
  if (!ultima) return null

  const { data: solicitud, error: errorSol } = await db
    .from('solicitud')
    .select('estado, resuelta_en')
    .eq('conversacion_id', ultima.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (errorSol) throw new Error(`solicitud: ${errorSol.message}`)
  if (!solicitud) return null
  const fila = solicitud as { estado: string; resuelta_en: string | null }
  return { estado: fila.estado, resueltaEn: fila.resuelta_en }
}

/** El origen del QR si existe y está activo; si no, el motor pregunta cómo llegó. */
async function origenActivo(
  db: SupabaseClient,
  codigo: string | null,
): Promise<{ codigo: string; nombre: string } | null> {
  if (!codigo) return null
  const { data, error } = await db
    .from('origen_qr')
    .select('codigo, nombre')
    .eq('codigo', codigo)
    .eq('activo', true)
    .maybeSingle()
  if (error) throw new Error(`origen_qr: ${error.message}`)
  return data ?? null
}

/** Primer mensaje: crea la conversación y responde la primera pregunta. */
async function iniciar(db: SupabaseClient, m: Entrada, ctx: Ctx, texto: string): Promise<Salida> {
  // El código se guarda aunque no exista o esté inactivo (queda el rastro);
  // `origenActivo` decide en cada mensaje si el motor lo usa.
  const origenCodigo = texto ? extraerOrigen(texto) : null
  const estado = estadoInicial({ nombrePerfil: m.nombrePerfil, origen: origenCodigo })

  const { error } = await db.from('bot_conversacion').insert({
    telefono: m.telefono,
    origen_codigo: origenCodigo,
    respuestas: estado.respuestas,
    paso: estado.paso,
    reintentos: estado.reintentos,
    nombre_perfil: m.nombrePerfil,
    ultimo_id_externo: m.idExterno,
    updated_at: ctx.ahora.toISOString(),
  })
  if (error) {
    // Otro mensaje del mismo teléfono la creó en paralelo: avanzar sobre esa.
    if (error.code === VIOLACION_UNICA) throw new Carrera()
    throw new Error(`bot_conversacion: ${error.message}`)
  }

  const pregunta = preguntaDe(estado, { nombrePerfil: m.nombrePerfil, nombreDueno: ctx.nombreDueno })
  return { responder: texto ? [pregunta] : [SOLO_TEXTO, pregunta] }
}

/** Guarda el estado solo si nadie lo cambió desde que se leyó. */
async function guardar(
  db: SupabaseClient,
  conv: FilaConversacion,
  m: Entrada,
  ctx: Ctx,
  cambios: { paso: string; respuestas: Respuestas; reintentos: number; estado?: 'terminada' },
): Promise<void> {
  let consulta = db
    .from('bot_conversacion')
    .update({ ...cambios, ultimo_id_externo: m.idExterno, updated_at: ctx.ahora.toISOString() })
    .eq('id', conv.id)
    .eq('estado', 'en_curso')
  consulta =
    conv.ultimo_id_externo === null
      ? consulta.is('ultimo_id_externo', null)
      : consulta.eq('ultimo_id_externo', conv.ultimo_id_externo)
  const { data, error } = await consulta.select('id')
  if (error) throw new Error(`bot_conversacion: ${error.message}`)
  if (!data || data.length === 0) throw new Carrera()
}

/** Crea la solicitud de la conversación, o devuelve la que ya existe. */
async function crearSolicitud(db: SupabaseClient, conv: FilaConversacion, r: Respuestas): Promise<string> {
  const existente = await solicitudDe(db, conv.id)
  if (existente) return existente

  // Las respuestas van crudas: un `revisar:<texto>` se guarda tal cual para
  // que el admin lo vea; «cómo llegó» queda en la conversación enlazada.
  const { data, error } = await db
    .from('solicitud')
    .insert({
      conversacion_id: conv.id,
      telefono: conv.telefono,
      nombre: r.nombre ?? null,
      email: r.email ?? null,
      rol_declarado: r.rol ?? null,
      coro_nombre: r.coro_nombre ?? null,
      parroquia: r.parroquia ?? null,
      ciudad: r.ciudad ?? null,
      integrantes: r.integrantes ?? null,
      origen_codigo: conv.origen_codigo,
    })
    .select('id')
    .single()
  if (error) {
    // Otro mensaje simultáneo la creó (índice único por conversación): se reutiliza.
    if (error.code === VIOLACION_UNICA) {
      const ganadora = await solicitudDe(db, conv.id)
      if (ganadora) return ganadora
    }
    throw new Error(`solicitud: ${error.message}`)
  }
  return data.id as string
}

async function solicitudDe(db: SupabaseClient, conversacionId: string): Promise<string | null> {
  const { data, error } = await db
    .from('solicitud')
    .select('id')
    .eq('conversacion_id', conversacionId)
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`solicitud: ${error.message}`)
  return (data?.id as string | undefined) ?? null
}

/** Etiqueta legible de una respuesta de opciones; un `revisar:` muestra el texto crudo. */
function etiqueta(campo: Campo & keyof typeof GUION.opciones, valor: string | undefined): string | null {
  if (!valor) return null
  if (valor.startsWith(PREFIJO_REVISAR)) return valor.slice(PREFIJO_REVISAR.length).trim() || null
  return GUION.opciones[campo].find((o) => o.valor === valor)?.etiqueta ?? valor
}

export function resumen(r: Respuestas, nombreOrigen: string | null, id: string, siteUrl: string): AvisoDueno {
  // Cada campo va limpio y acotado: Meta rechaza parámetros con saltos de
  // línea, tabs o muchos espacios. El enlace solo se limpia (cortarlo lo rompe).
  const p = parametroPlantilla
  return {
    nombre: p(r.nombre ?? '') || 'Sin nombre',
    rol: p(etiqueta('rol', r.rol) ?? '') || 'sin rol',
    coro: p(r.coro_nombre ?? '') || 'sin coro',
    ciudad: p(r.ciudad ?? '') || 'sin ciudad',
    integrantes: p(etiqueta('integrantes', r.integrantes) ?? '') || 'sin dato',
    origen: p(nombreOrigen ?? etiqueta('como_llego', r.como_llego) ?? '') || 'sin origen',
    enlace: `${siteUrl.replace(/\/+$/, '')}/admin/solicitudes/${id}`.replace(/\s+/g, ''),
  }
}
