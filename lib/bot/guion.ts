/**
 * Guion del bot de WhatsApp (spec 2026-12-20-qr-bot-solicitudes §3).
 *
 * Solo datos: los textos en tuteo y las opciones numeradas. El motor puro
 * `lib/motores/bot-perfil.ts` los recorre; aquí no hay lógica.
 *
 * `valor` es lo que se guarda en `bot_conversacion.respuestas` (slug estable,
 * no la etiqueta, para que cambiar un texto no rompa los datos viejos).
 */

export type OpcionGuion = { valor: string; etiqueta: string }

export const GUION = {
  saludo: '¡Hola! 🎶 Soy el asistente del Cancionero, la app de cantos para coros. Te hago unas preguntas rápidas para sumarte.',

  /** `{nombre}` es el nombre de perfil de WhatsApp. */
  confirmarNombre: '¿Te llamo {nombre}?',
  nombre: '¿Cómo te llamas?',
  rol: '¿Qué haces en el coro?',
  coroNombre: '¿Cómo se llama tu coro?',
  parroquia: '¿De qué parroquia o comunidad es? Si no tiene o prefieres no decirlo, responde 0.',
  ciudad: '¿En qué ciudad está?',
  integrantes: '¿Cuántas personas son más o menos en el coro?',
  email: '¿A qué correo te enviamos la invitación para entrar? Si no tienes, responde 0.',
  comoLlego: '¿Cómo llegaste al Cancionero?',

  /** `{nombre}` y `{dueno}`. */
  cierre: '¡Gracias, {nombre}! Ya le avisé a {dueno}; te llegará un correo para entrar cuando esté listo 🙌',
  /** Igual que `cierre`, para quien no dejó correo: el dueño le escribe por acá. */
  cierreSinCorreo: '¡Gracias, {nombre}! Ya le avisé a {dueno}; te escribirá por este WhatsApp para ver cómo darte acceso 🙌',
  yaTenemos: 'Ya tenemos tu solicitud 🙌 Te escribimos pronto.',
  /** Respuesta en los 7 días tras un descarte (no vuelve a abrir las preguntas). */
  trasDescarte: 'Gracias a ti 🙏 Si más adelante quieres volver a intentarlo, escanea el código QR de nuevo.',

  respondeConNumero: 'Responde con el número 🙂',
  textoInvalido: 'No te entendí 🙂 ¿Me lo escribes de nuevo?',
  correoInvalido: 'Ese correo no parece válido. Revísalo y escríbelo de nuevo, o responde 0 si no tienes 🙂',

  opciones: {
    confirmar_nombre: [
      { valor: 'si', etiqueta: 'Sí' },
      { valor: 'otro', etiqueta: 'Otro nombre' },
    ],
    rol: [
      { valor: 'director', etiqueta: 'Dirijo un coro' },
      { valor: 'instrumento', etiqueta: 'Toco un instrumento' },
      { valor: 'canto', etiqueta: 'Canto' },
      { valor: 'sin_coro', etiqueta: 'Todavía no estoy en un coro' },
    ],
    integrantes: [
      { valor: '<10', etiqueta: 'Menos de 10' },
      { valor: '10-20', etiqueta: '10 a 20' },
      { valor: '21-40', etiqueta: '21 a 40' },
      { valor: '>40', etiqueta: 'Más de 40' },
    ],
    como_llego: [
      { valor: 'referido', etiqueta: 'Me lo pasó alguien del coro' },
      { valor: 'parroquia', etiqueta: 'Lo vi en la parroquia' },
      { valor: 'otro', etiqueta: 'Otro' },
    ],
  },
} as const satisfies {
  opciones: Record<string, readonly OpcionGuion[]>
} & Record<string, unknown>
