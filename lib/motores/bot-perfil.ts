/**
 * Motor puro del guion del bot de WhatsApp (spec 2026-12-20-qr-bot-solicitudes §3).
 *
 * Recibe el estado guardado de la conversación y el texto nuevo; devuelve el
 * estado siguiente, los mensajes a responder y si la conversación terminó.
 * Sin base, sin red, sin reloj. Los textos viven en `lib/bot/guion.ts`.
 *
 * Reglas:
 * - Opción válida = `n`, `n)` o la etiqueta exacta (sin tildes ni mayúsculas).
 * - Inválida → repite la pregunta con «Responde con el número 🙂». Al tercer
 *   inválido seguido en un campo de opciones acepta el texto crudo con prefijo
 *   `revisar:` y sigue.
 * - «0» / «saltar» valen solo en parroquia (no se guarda nada).
 * - El correo se pide hasta que sea válido: sin límite ni `revisar:`.
 * - Con rol «Todavía no estoy en un coro» se saltan coro, parroquia, ciudad e
 *   integrantes. Con origen del QR se salta «cómo llegó».
 * - Reenviar el código del QR a mitad de camino repite la pregunta actual.
 */
import { z } from 'zod'
import { GUION, type OpcionGuion } from '../bot/guion'
import { normalizarBusqueda } from './busqueda'
import { normalizarEmail } from './invitacion'

export type Campo =
  | 'confirmar_nombre'
  | 'nombre'
  | 'rol'
  | 'coro_nombre'
  | 'parroquia'
  | 'ciudad'
  | 'integrantes'
  | 'email'
  | 'como_llego'

export type Respuestas = Partial<Record<Campo, string>>

export type EstadoBot = {
  paso: Campo | 'fin'
  respuestas: Respuestas
  /** Respuestas inválidas seguidas en el paso actual. */
  reintentos: number
}

type Entrada = { nombrePerfil: string | null; origen: string | null }
type CtxPregunta = { nombrePerfil: string | null; nombreDueno: string }
type CtxAvanzar = Entrada & { nombreDueno: string }
type Resultado = { estado: EstadoBot; responder: string[]; terminado: boolean }

/** Máximo de respuestas inválidas seguidas antes de aceptar texto crudo. */
const MAX_REINTENTOS = 2
const PREFIJO_REVISAR = 'revisar:'
/** Un código de QR escrito de nuevo: `CANCIONERO-SANJOSE`. */
const CODIGO_QR = /CANCIONERO-[A-Z0-9-]{2,30}/i

const correoValido = z.email()

/** «0», «no», «no tengo (correo)», «sin correo», «saltar»: la persona no tiene correo. */
const SIN_CORREO = /^(0|no|saltar|(no tengo|sin)( (correo|email|mail|e-?mail))?)$/

type CampoOpciones = keyof typeof GUION.opciones

function opcionesDe(paso: Campo): readonly OpcionGuion[] | null {
  return paso in GUION.opciones ? GUION.opciones[paso as CampoOpciones] : null
}

/** Valor de la opción que el texto elige, o `null` si no coincide con ninguna. */
function elegirOpcion(opciones: readonly OpcionGuion[], texto: string): string | null {
  const limpio = normalizarBusqueda(texto)
  const numero = /^(\d+)\)?$/.exec(limpio)
  if (numero) return opciones[Number(numero[1]) - 1]?.valor ?? null
  return opciones.find((o) => normalizarBusqueda(o.etiqueta) === limpio)?.valor ?? null
}

function listar(pregunta: string, opciones: readonly OpcionGuion[]): string {
  return [pregunta, ...opciones.map((o, i) => `${i + 1}) ${o.etiqueta}`)].join('\n')
}

export function estadoInicial(entrada: Entrada): EstadoBot {
  return {
    paso: entrada.nombrePerfil ? 'confirmar_nombre' : 'nombre',
    respuestas: {},
    reintentos: 0,
  }
}

export function preguntaDe(estado: EstadoBot, ctx: CtxPregunta): string {
  const { respuestas } = estado
  switch (estado.paso) {
    case 'confirmar_nombre':
      return listar(
        `${GUION.saludo}\n\n${GUION.confirmarNombre.replace('{nombre}', () => ctx.nombrePerfil ?? '')}`,
        GUION.opciones.confirmar_nombre,
      )
    case 'nombre':
      // El saludo solo va si aún no se le saludó (no hubo «Otro nombre»).
      return respuestas.confirmar_nombre ? GUION.nombre : `${GUION.saludo} ${GUION.nombre}`
    case 'rol':
      return listar(GUION.rol, GUION.opciones.rol)
    case 'coro_nombre':
      return GUION.coroNombre
    case 'parroquia':
      return GUION.parroquia
    case 'ciudad':
      return GUION.ciudad
    case 'integrantes':
      return listar(GUION.integrantes, GUION.opciones.integrantes)
    case 'email':
      return GUION.email
    case 'como_llego':
      return listar(GUION.comoLlego, GUION.opciones.como_llego)
    case 'fin':
      // Reemplazo con función y en una pasada: el texto de la persona va
      // literal (un `$&` o un `{dueno}` en su nombre no se interpretan).
      return (respuestas.email ? GUION.cierre : GUION.cierreSinCorreo).replace(/\{(nombre|dueno)\}/g, (_, clave: string) =>
        clave === 'nombre' ? (respuestas.nombre ?? '') : ctx.nombreDueno,
      )
  }
}

/** Paso que sigue a `paso` dadas las respuestas ya guardadas y si el QR trae origen. */
function siguientePaso(paso: Campo, respuestas: Respuestas, origen: string | null): Campo | 'fin' {
  switch (paso) {
    case 'confirmar_nombre':
      return respuestas.confirmar_nombre === 'si' ? 'rol' : 'nombre'
    case 'nombre':
      return 'rol'
    case 'rol':
      return respuestas.rol === 'sin_coro' ? 'email' : 'coro_nombre'
    case 'coro_nombre':
      return 'parroquia'
    case 'parroquia':
      return 'ciudad'
    case 'ciudad':
      return 'integrantes'
    case 'integrantes':
      return 'email'
    case 'email':
      return origen ? 'fin' : 'como_llego'
    case 'como_llego':
      return 'fin'
  }
}

/** Qué guardar con `texto` en `paso`, o `null` si la respuesta no vale. */
type Lectura = { guardar: string | null } | null

function leer(paso: Campo, texto: string): Lectura {
  const opciones = opcionesDe(paso)
  if (opciones) {
    const valor = elegirOpcion(opciones, texto)
    return valor === null ? null : { guardar: valor }
  }
  const limpio = texto.trim()
  if (paso === 'email') {
    // Sin correo la solicitud llega igual: el admin lo pide por WhatsApp y lo agrega.
    if (SIN_CORREO.test(normalizarBusqueda(limpio))) return { guardar: null }
    const correo = normalizarEmail(texto)
    return correoValido.safeParse(correo).success ? { guardar: correo } : null
  }
  if (paso === 'parroquia' && (limpio === '0' || normalizarBusqueda(limpio) === 'saltar')) {
    return { guardar: null }
  }
  if (limpio === '' || limpio === '0') return null
  return { guardar: limpio }
}

function mensajeInvalido(paso: Campo): string {
  if (opcionesDe(paso)) return GUION.respondeConNumero
  return paso === 'email' ? GUION.correoInvalido : GUION.textoInvalido
}

export function avanzar(estado: EstadoBot, texto: string, ctx: CtxAvanzar): Resultado {
  const ctxPregunta = { nombrePerfil: ctx.nombrePerfil, nombreDueno: ctx.nombreDueno }

  if (estado.paso === 'fin') {
    // Ya se creó la solicitud al terminar: `terminado` queda en false para no repetirla.
    return { estado, responder: [GUION.yaTenemos], terminado: false }
  }

  const paso = estado.paso

  if (CODIGO_QR.test(texto)) {
    return { estado, responder: [preguntaDe(estado, ctxPregunta)], terminado: false }
  }

  const lectura = leer(paso, texto)
  let guardar: string | null
  if (lectura) {
    guardar = lectura.guardar
  } else if (opcionesDe(paso) && estado.reintentos >= MAX_REINTENTOS) {
    // Tercer inválido en un campo de opciones: se guarda crudo, para revisión.
    guardar = `${PREFIJO_REVISAR}${texto.trim()}`
  } else {
    const siguiente = { ...estado, reintentos: estado.reintentos + 1 }
    return {
      estado: siguiente,
      responder: [`${mensajeInvalido(paso)}\n\n${preguntaDe(siguiente, ctxPregunta)}`],
      terminado: false,
    }
  }

  const respuestas: Respuestas = { ...estado.respuestas }
  if (guardar !== null) respuestas[paso] = guardar
  // «Sí, llámame así»: el nombre sale del perfil de WhatsApp.
  if (paso === 'confirmar_nombre' && guardar === 'si' && ctx.nombrePerfil) {
    respuestas.nombre = ctx.nombrePerfil
  }

  const sigPaso = siguientePaso(paso, respuestas, ctx.origen)
  const siguiente: EstadoBot = { paso: sigPaso, respuestas, reintentos: 0 }
  return {
    estado: siguiente,
    responder: [preguntaDe(siguiente, ctxPregunta)],
    terminado: sigPaso === 'fin',
  }
}
