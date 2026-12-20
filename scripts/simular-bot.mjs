#!/usr/bin/env node
/**
 * Simula a crm-mj reenviando mensajes de WhatsApp al bot del Cancionero.
 *
 * Firma cada cuerpo con CANCIONERO_BOT_SECRETO (HMAC-SHA256) y lo manda a
 * POST <url>/api/bot/whatsapp. Solo para desarrollo, contra el Supabase LOCAL:
 *
 *   node --env-file=.env.development.local scripts/simular-bot.mjs [opciones]
 *
 * Opciones:
 *   --telefono 56900000001   teléfono de prueba (E.164 sin +)
 *   --nombre "Ana Prueba"    nombre de perfil de WhatsApp ("" = sin nombre)
 *   --origen SANJOSE         código del QR del primer mensaje ("" = sin código)
 *   --url http://localhost:3002
 *   --repetir                reenvía cada mensaje con el mismo idExterno
 *   --firma-mala             manda el primer mensaje con una firma falsa y sale
 *   --tipo audio             manda un solo mensaje de ese tipo (sin texto) y sale
 *   --solo "texto"           manda un solo mensaje de texto y sale
 *   --rafaga "a" "b" ...     manda esos textos a la vez (sin esperar respuestas)
 *
 * Sin --solo/--tipo/--rafaga recorre el guion completo: confirmar nombre,
 * dirijo un coro, coro, parroquia, ciudad, integrantes, correo y (si el QR no
 * trae origen) cómo llegó. Se detiene cuando la respuesta trae `terminado`.
 */
import { createHmac } from 'node:crypto'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    telefono: { type: 'string', default: '56900000001' },
    nombre: { type: 'string', default: 'Ana Prueba' },
    origen: { type: 'string', default: 'SANJOSE' },
    url: { type: 'string', default: 'http://localhost:3002' },
    repetir: { type: 'boolean', default: false },
    'firma-mala': { type: 'boolean', default: false },
    tipo: { type: 'string' },
    solo: { type: 'string' },
    rafaga: { type: 'boolean', default: false },
  },
})

const secreto = process.env.CANCIONERO_BOT_SECRETO
if (!secreto) {
  console.error('Falta CANCIONERO_BOT_SECRETO (usa --env-file=.env.development.local).')
  process.exit(1)
}

const endpoint = `${values.url.replace(/\/+$/, '')}/api/bot/whatsapp`
const nombrePerfil = values.nombre === '' ? null : values.nombre
let contador = 0

function mensaje(texto, tipo = 'text') {
  contador += 1
  return {
    telefono: values.telefono,
    nombrePerfil,
    texto,
    tipo,
    idExterno: `sim-${Date.now()}-${contador}`,
    ocurridoEn: new Date().toISOString(),
  }
}

async function enviar(m, { firmaMala = false } = {}) {
  const cuerpo = JSON.stringify(m)
  const firma = firmaMala ? 'f'.repeat(64) : createHmac('sha256', secreto).update(cuerpo).digest('hex')
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-cancionero-firma': firma },
    body: cuerpo,
  })
  const texto = await res.text()
  let json
  try {
    json = JSON.parse(texto)
  } catch {
    json = texto
  }
  return { status: res.status, json }
}

function mostrar(m, { status, json }, etiqueta = '') {
  console.log(`\n→ ${etiqueta}[${m.tipo}] ${JSON.stringify(m.texto)}  (${m.idExterno})`)
  console.log(`← ${status}`)
  if (json && Array.isArray(json.responder)) {
    if (json.responder.length === 0) console.log('   (responder vacío)')
    for (const r of json.responder) console.log(r.replace(/^/gm, '   '))
    if (json.terminado) console.log('   terminado: true')
    if (json.avisarDueno) console.log(`   avisarDueno: ${JSON.stringify(json.avisarDueno)}`)
  } else {
    console.log(`   ${JSON.stringify(json)}`)
  }
}

async function enviarYMostrar(m) {
  const r = await enviar(m)
  mostrar(m, r)
  if (values.repetir) mostrar(m, await enviar(m), '(repetido) ')
  return r
}

const primero = values.origen
  ? `Hola, quiero conocer el Cancionero 🎶 (código CANCIONERO-${values.origen})`
  : 'Hola, quiero conocer el Cancionero 🎶'

if (values['firma-mala']) {
  const m = mensaje(primero)
  mostrar(m, await enviar(m, { firmaMala: true }), '(firma mala) ')
} else if (values.tipo) {
  await enviarYMostrar(mensaje(null, values.tipo))
} else if (values.solo !== undefined) {
  await enviarYMostrar(mensaje(values.solo))
} else if (values.rafaga) {
  const mensajes = positionals.map((t) => mensaje(t))
  const respuestas = await Promise.all(mensajes.map((m) => enviar(m)))
  mensajes.forEach((m, i) => mostrar(m, respuestas[i], '(ráfaga) '))
} else {
  const guion = [
    primero,
    nombrePerfil ? '1' : 'Ana Prueba', // «Sí» o el nombre escrito
    '1', // Dirijo un coro
    'Coro de Prueba',
    'Parroquia de Prueba',
    'Santiago',
    '2', // 10 a 20
    'ana.prueba@ejemplo.cl',
    '1', // cómo llegó (solo si el QR no trae origen activo)
  ]
  for (const texto of guion) {
    const { status, json } = await enviarYMostrar(mensaje(texto))
    if (status !== 200 || json?.terminado) break
  }
}
