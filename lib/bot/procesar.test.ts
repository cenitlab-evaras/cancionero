import { describe, expect, test } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { GUION } from './guion'
import { procesarMensaje, resumen, type Entrada } from './procesar'

/**
 * Base de juguete para la rama «ya tenemos tu solicitud»: sin conversación en
 * curso, la última terminada tiene una solicitud pendiente.
 */
function baseConSolicitud(estadoSolicitud: string, resueltaEn: string | null = null): SupabaseClient {
  const respuestas: Record<string, unknown> = {
    bot_mensaje_procesado: null,
    bot_conversacion: null,
    solicitud: { estado: estadoSolicitud, resuelta_en: resueltaEn },
  }
  const desde = (tablaNombre: string) => {
    const filtros: Record<string, unknown> = {}
    const q = {
      insert: async () => ({ error: null }),
      delete: () => q,
      select: () => q,
      eq: (col: string, val: unknown) => {
        filtros[col] = val
        return q
      },
      order: () => q,
      limit: () => q,
      maybeSingle: async () => {
        if (tablaNombre === 'bot_conversacion') {
          // en_curso: no hay; terminada: la última.
          return { data: filtros.estado === 'terminada' ? { id: 'conv-1' } : null, error: null }
        }
        return { data: respuestas[tablaNombre], error: null }
      },
    }
    return q
  }
  return { from: desde } as unknown as SupabaseClient
}

const MENSAJE: Entrada = {
  telefono: '56900000001',
  nombrePerfil: 'Ana',
  texto: 'Gracias 🙏',
  tipo: 'text',
  idExterno: 'wamid-1',
  ocurridoEn: null,
}
const CTX = { ahora: new Date('2026-12-20T12:00:00Z'), nombreDueno: 'Eduardo', siteUrl: 'https://cantoral.prueba/' }

describe('procesarMensaje — ya tenemos tu solicitud', () => {
  test('responde «ya tenemos» y marca `terminado` para que crm-mj cierre con gracia', async () => {
    const salida = await procesarMensaje(baseConSolicitud('pendiente'), MENSAJE, CTX)
    expect(salida).toEqual({ responder: [GUION.yaTenemos], terminado: true })
  })
})

describe('procesarMensaje — tras un descarte reciente', () => {
  test('un «Gracias» recibe el cierre y no vuelve a abrir las preguntas', async () => {
    const salida = await procesarMensaje(baseConSolicitud('descartada', '2026-12-19T12:00:00Z'), MENSAJE, CTX)
    expect(salida).toEqual({ responder: [GUION.trasDescarte], terminado: true })
  })
})

describe('resumen (parámetros de la plantilla al dueño)', () => {
  test('cada campo sin saltos, tabs ni espacios repetidos, y acotado a 60', () => {
    const a = resumen(
      {
        nombre: 'Ana\nMaría',
        rol: 'revisar:canto\ty toco\n\n\nguitarra',
        coro_nombre: `Coro ${'muy '.repeat(30)}largo`,
        ciudad: '  Talca     centro ',
        integrantes: '10_20',
      },
      null,
      'id-1',
      CTX.siteUrl,
    )
    for (const v of Object.values(a)) expect(v).not.toMatch(/[\n\t]| {5,}/)
    expect(a.nombre).toBe('Ana María')
    expect(a.rol).toBe('canto y toco guitarra')
    expect(a.ciudad).toBe('Talca centro')
    expect(Array.from(a.coro)).toHaveLength(60)
    expect(a.coro.endsWith('…')).toBe(true)
    expect(a.enlace).toBe('https://cantoral.prueba/admin/solicitudes/id-1')
  })

  test('un campo que queda vacío tras limpiar usa su texto por defecto', () => {
    const a = resumen({ nombre: ' \n ' }, null, 'id-1', CTX.siteUrl)
    expect(a.nombre).toBe('Sin nombre')
    expect(a.origen).toBe('sin origen')
  })
})
