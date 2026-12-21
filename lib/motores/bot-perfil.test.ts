import { describe, expect, test } from 'vitest'
import { avanzar, estadoInicial, preguntaDe, type EstadoBot } from './bot-perfil'

const DUENO = 'Eduardo'

type Entrada = { nombrePerfil: string | null; origen: string | null }

/** Corre una lista de textos desde el estado inicial y devuelve el último resultado. */
function correr(entrada: Entrada, textos: string[]) {
  const ctx = { ...entrada, nombreDueno: DUENO }
  let estado = estadoInicial(entrada)
  let ultimo = { estado, responder: [] as string[], terminado: false }
  for (const texto of textos) {
    ultimo = avanzar(estado, texto, ctx)
    estado = ultimo.estado
  }
  return ultimo
}

const conPerfilYOrigen: Entrada = { nombrePerfil: 'María', origen: 'SANJOSE' }
const sinPerfilNiOrigen: Entrada = { nombrePerfil: null, origen: null }

describe('bot-perfil · guion', () => {
  test('recorrido completo con nombre de perfil y origen', () => {
    const r = correr(conPerfilYOrigen, ['1', '2', 'San José', '0', 'Santiago', '2', 'maria@x.cl'])
    expect(r.terminado).toBe(true)
    expect(r.estado.paso).toBe('fin')
    expect(r.estado.respuestas.nombre).toBe('María')
    expect(r.estado.respuestas.rol).toBe('instrumento')
    expect(r.estado.respuestas.coro_nombre).toBe('San José')
    expect(r.estado.respuestas.parroquia).toBeUndefined()
    expect(r.estado.respuestas.ciudad).toBe('Santiago')
    expect(r.estado.respuestas.integrantes).toBe('10-20')
    expect(r.estado.respuestas.email).toBe('maria@x.cl')
    expect(r.estado.respuestas.como_llego).toBeUndefined()
    const ultimo = r.responder.join('\n')
    expect(ultimo).toContain('¡Gracias, María!')
    expect(ultimo).toContain('Eduardo')
  })

  test('sin nombre de perfil pregunta el nombre con el saludo', () => {
    const estado = estadoInicial(sinPerfilNiOrigen)
    expect(estado.paso).toBe('nombre')
    expect(preguntaDe(estado, { nombrePerfil: null, nombreDueno: DUENO })).toBe(
      '¡Hola! 🎶 Soy el asistente del Cancionero, la app de cantos para coros. Te hago unas preguntas rápidas para sumarte. ¿Cómo te llamas?',
    )
  })

  test('con nombre de perfil ofrece "¿Te llamo María?"', () => {
    const estado = estadoInicial(conPerfilYOrigen)
    expect(estado.paso).toBe('confirmar_nombre')
    const p = preguntaDe(estado, { nombrePerfil: 'María', nombreDueno: DUENO })
    expect(p).toContain('¿Te llamo María?')
    expect(p).toContain('1) Sí')
    expect(p).toContain('2) Otro nombre')
  })

  test('"Otro nombre" pide el nombre sin repetir el saludo', () => {
    const r = correr(conPerfilYOrigen, ['2'])
    expect(r.estado.paso).toBe('nombre')
    expect(r.responder).toEqual(['¿Cómo te llamas?'])
    const r2 = avanzar(r.estado, 'Pedro', { ...conPerfilYOrigen, nombreDueno: DUENO })
    expect(r2.estado.respuestas.nombre).toBe('Pedro')
    expect(r2.estado.paso).toBe('rol')
  })

  test('sin origen pregunta cómo llegó', () => {
    const r = correr(sinPerfilNiOrigen, ['Pedro', '3', 'Coro Mayor', 'Parroquia X', 'Temuco', '1', 'p@x.cl'])
    expect(r.estado.paso).toBe('como_llego')
    expect(r.terminado).toBe(false)
    const r2 = avanzar(r.estado, '2', { ...sinPerfilNiOrigen, nombreDueno: DUENO })
    expect(r2.estado.respuestas.como_llego).toBe('parroquia')
    expect(r2.terminado).toBe(true)
    expect(r2.estado.respuestas.rol).toBe('canto')
  })

  test('rol 4 salta las preguntas del coro', () => {
    const r = correr(conPerfilYOrigen, ['1', '4'])
    expect(r.estado.respuestas.rol).toBe('sin_coro')
    expect(r.estado.paso).toBe('email')
  })

  test('acepta "2", "2)" y la etiqueta sin tildes', () => {
    const valores = ['2', '2)', 'toco un instrumento', 'Toco un Instrumento'].map(
      (t) => correr(conPerfilYOrigen, ['1', t]).estado.respuestas.rol,
    )
    expect(new Set(valores)).toEqual(new Set(['instrumento']))
    // etiqueta con tilde que se escribe sin ella
    expect(correr(conPerfilYOrigen, ['1', 'todavia no estoy en un coro']).estado.respuestas.rol).toBe('sin_coro')
    expect(correr(conPerfilYOrigen, ['1', '1', 'C', 'P', 'Ciudad', 'mas de 40']).estado.respuestas.integrantes).toBe(
      '>40',
    )
  })

  test('respuesta inválida repite con "Responde con el número 🙂" y suma reintentos', () => {
    const r1 = correr(conPerfilYOrigen, ['1', 'quizás'])
    expect(r1.estado.paso).toBe('rol')
    expect(r1.estado.reintentos).toBe(1)
    expect(r1.terminado).toBe(false)
    expect(r1.responder.join('\n')).toContain('Responde con el número 🙂')
    expect(r1.responder.join('\n')).toContain('Dirijo un coro')

    const r2 = correr(conPerfilYOrigen, ['1', 'quizás', '9'])
    expect(r2.estado.paso).toBe('rol')
    expect(r2.estado.reintentos).toBe(2)
  })

  test('al tercer inválido en un campo de opciones guarda el texto crudo con "revisar:"', () => {
    const r = correr(conPerfilYOrigen, ['1', 'quizás', 'no sé', 'Dirijo, pero a veces canto'])
    expect(r.estado.respuestas.rol).toBe('revisar:Dirijo, pero a veces canto')
    expect(r.estado.paso).toBe('coro_nombre')
    expect(r.estado.reintentos).toBe(0)
  })

  test('el contador de reintentos se reinicia al responder bien', () => {
    const r = correr(conPerfilYOrigen, ['1', 'x', 'y', '2', 'Coro', 'Parroquia', 'Ciudad', 'z', 'z', '3'])
    expect(r.estado.respuestas.rol).toBe('instrumento')
    expect(r.estado.respuestas.integrantes).toBe('21-40')
    expect(r.estado.reintentos).toBe(0)
  })

  test('el correo se pide hasta que sea válido', () => {
    const r = correr(conPerfilYOrigen, ['1', '4', 'a', 'b', 'c@', 'sin arroba', 'x@y'])
    expect(r.estado.paso).toBe('email')
    expect(r.estado.respuestas.email).toBeUndefined()
    expect(r.estado.reintentos).toBe(5)
    expect(r.terminado).toBe(false)
    const guardado = Object.values(r.estado.respuestas).join('|')
    expect(guardado).not.toContain('revisar:')
    // y al sexto intento válido avanza
    const ok = avanzar(r.estado, 'bien@x.cl', { ...conPerfilYOrigen, nombreDueno: DUENO })
    expect(ok.terminado).toBe(true)
    expect(ok.estado.reintentos).toBe(0)
  })

  test('sin correo: «0» o «no tengo» terminan sin guardar correo', () => {
    for (const texto of ['0', 'no tengo', 'No tengo correo', 'sin correo', 'NO']) {
      const r = correr(conPerfilYOrigen, ['1', '4', texto])
      expect(r.terminado, texto).toBe(true)
      expect(r.estado.paso, texto).toBe('fin')
      expect(r.estado.respuestas.email, texto).toBeUndefined()
    }
  })

  test('sin correo y sin origen sigue a «cómo llegaste»', () => {
    const r = correr(sinPerfilNiOrigen, ['Ana', '4', '0'])
    expect(r.estado.paso).toBe('como_llego')
    expect(r.estado.respuestas.email).toBeUndefined()
  })

  test('el cierre sin correo no promete un correo', () => {
    const r = correr(conPerfilYOrigen, ['1', '4', '0'])
    const cierre = r.responder.join('\n')
    expect(cierre).toContain(`Ya le avisé a ${DUENO}`)
    expect(cierre).not.toMatch(/te llegará un correo/)
    expect(cierre).toMatch(/WhatsApp/)
  })

  test('la pregunta del correo dice cómo saltarla', () => {
    const r = correr(conPerfilYOrigen, ['1', '4'])
    expect(r.responder.join('\n')).toMatch(/0/)
  })

  test('el correo se normaliza', () => {
    const r = correr(conPerfilYOrigen, ['1', '4', ' Maria@Gmail.com '])
    expect(r.estado.respuestas.email).toBe('maria@gmail.com')
  })

  test('"0" solo vale en parroquia', () => {
    const r = correr(conPerfilYOrigen, ['1', '2', 'San José', '0', '0'])
    expect(r.estado.paso).toBe('ciudad')
    expect(r.estado.respuestas.ciudad).toBeUndefined()
    expect(r.estado.reintentos).toBe(1)
    const rol0 = correr(conPerfilYOrigen, ['1', '0'])
    expect(rol0.estado.paso).toBe('rol')
  })

  test('"saltar" también vale en parroquia y no se guarda', () => {
    const r = correr(conPerfilYOrigen, ['1', '2', 'San José', 'Saltar'])
    expect(r.estado.paso).toBe('ciudad')
    expect(r.estado.respuestas.parroquia).toBeUndefined()
  })

  test('un texto libre vacío no avanza', () => {
    const r = correr(sinPerfilNiOrigen, ['   '])
    expect(r.estado.paso).toBe('nombre')
    expect(r.estado.reintentos).toBe(1)
  })

  test('reenviar el código a mitad no reinicia', () => {
    const antes = correr(conPerfilYOrigen, ['1', '2', 'San José', 'Parroquia Sur'])
    expect(antes.estado.paso).toBe('ciudad')
    const r = avanzar(antes.estado, 'Hola CANCIONERO-SANJOSE', { ...conPerfilYOrigen, nombreDueno: DUENO })
    expect(r.estado).toEqual(antes.estado)
    expect(r.terminado).toBe(false)
    expect(r.responder).toEqual([preguntaDe(antes.estado, { nombrePerfil: 'María', nombreDueno: DUENO })])
    expect(r.responder[0]).toContain('ciudad')
  })

  test('estado fin responde "Ya tenemos tu solicitud 🙌 Te escribimos pronto."', () => {
    const fin = correr(conPerfilYOrigen, ['1', '4', 'a@b.cl'])
    expect(fin.estado.paso).toBe('fin')
    const r = avanzar(fin.estado, 'hola otra vez', { ...conPerfilYOrigen, nombreDueno: DUENO })
    expect(r.responder).toEqual(['Ya tenemos tu solicitud 🙌 Te escribimos pronto.'])
    expect(r.estado).toEqual(fin.estado)
    // ya terminó antes: no vuelve a pedir crear la solicitud
    expect(r.terminado).toBe(false)
  })

  test('el motor no muta el estado recibido', () => {
    const inicial: EstadoBot = estadoInicial(conPerfilYOrigen)
    const copia = structuredClone(inicial)
    avanzar(inicial, '1', { ...conPerfilYOrigen, nombreDueno: DUENO })
    expect(inicial).toEqual(copia)
  })
})

describe('texto de la persona en las plantillas del guion', () => {
  test('un nombre con `$&` o `{dueno}` se muestra literal', () => {
    const ctx = { nombrePerfil: 'Ana $&', nombreDueno: DUENO }
    expect(preguntaDe(estadoInicial({ nombrePerfil: 'Ana $&', origen: null }), ctx)).toContain('¿Te llamo Ana $&?')

    const fin: EstadoBot = { paso: 'fin', respuestas: { nombre: 'Ana $& {dueno}' }, reintentos: 0 }
    const cierre = preguntaDe(fin, ctx)
    expect(cierre).toContain('¡Gracias, Ana $& {dueno}!')
    expect(cierre).toContain(`Ya le avisé a ${DUENO};`)
  })
})
