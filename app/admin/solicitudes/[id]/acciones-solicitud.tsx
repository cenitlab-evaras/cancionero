'use client'

import { useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { agregarCorreo, crearCoroDesdeSolicitud, descartarSolicitud, sumarComoMiembro } from '../acciones'
import TituloSeccion from '@/app/componentes/titulo-seccion'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'
import { enlaceWhatsApp, textoAvisoDescarte, ventanaWhatsApp } from '@/lib/motores/aviso-descarte'
import { ZONA_DEL_CORO } from '@/lib/motores/fecha'

type Donde = 'sumar' | 'crear' | 'descartar' | 'correo'
type Salida = 'sumar' | 'crear' | 'descartar'

type Resultado = { ok: true; aviso?: string; enviado?: boolean } | { ok: false; error: string }

const horaDelCoro = (d: Date) =>
  d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: ZONA_DEL_CORO })

const campo =
  'tactil rounded-[14px] border border-borde-fuerte bg-superficie px-3.5 text-base text-texto placeholder:text-texto-tenue focus:border-acento disabled:opacity-40'

/**
 * Las tres salidas de una solicitud (§5): sumar como miembro, crear coro nuevo
 * o descartar. Queda montada también cuando la solicitud ya se resolvió, para
 * que el resultado (o el aviso de que el correo no salió) siga a la vista
 * después del refresco.
 *
 * Un selector muestra una salida a la vez (a 360 px, tres formularios seguidos
 * obligaban a bajar mucho). Viene elegida la que calza con el rol declarado:
 * quien dirige un coro suele querer uno propio; los demás, sumarse a uno.
 */
export default function AccionesSolicitud({
  solicitudId,
  pendiente,
  tieneCorreo,
  rolDeclarado,
  coros,
  coroPorDefecto,
  coroNombre,
  parroquia: parroquiaInicial,
  nombrePersona,
  telefono,
  nombre: nombreDeclarado,
  ultimoMensajeEn,
  ahora,
}: {
  solicitudId: string
  pendiente: boolean
  tieneCorreo: boolean
  rolDeclarado: string | null
  coros: { id: string; nombre: string }[]
  coroPorDefecto: string
  coroNombre: string
  parroquia: string
  nombrePersona: string
  telefono: string
  nombre: string | null
  /** Último mensaje de la persona: abre la ventana de 24 h de WhatsApp. */
  ultimoMensajeEn: string | null
  /** El «ahora» del servidor (ISO), para que la ventana no cambie al hidratar. */
  ahora: string
}) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  // El error se muestra junto al botón que lo produjo: a 360 px, arriba de
  // todo quedaría fuera de la vista de quien tocó «Descartar».
  const [error, setError] = useState<{ donde: Donde; texto: string } | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [coroId, setCoroId] = useState(coroPorDefecto)
  const [nombre, setNombre] = useState(coroNombre)
  const [parroquia, setParroquia] = useState(parroquiaInicial)
  const [nota, setNota] = useState('')
  const [correo, setCorreo] = useState('')
  const [salida, setSalida] = useState<Salida>(rolDeclarado === 'director' ? 'crear' : 'sumar')
  const [confirmando, setConfirmando] = useState(false)
  // Aviso al descartar (spec 2026-12-22): marcado por defecto si la ventana sigue abierta.
  const ventana = ventanaWhatsApp(ultimoMensajeEn, new Date(ahora))
  const [avisar, setAvisar] = useState(ventana.abierta)
  const [falloWhatsApp, setFalloWhatsApp] = useState(false)
  const textoAviso = textoAvisoDescarte(nombreDeclarado)
  const escribirleYo = (
    <a
      href={enlaceWhatsApp(telefono, textoAviso)}
      target="_blank"
      rel="noopener noreferrer"
      className={clasesBotonIcono('borde', 'w-full text-sm')}
    >
      Escribirle desde mi WhatsApp
    </a>
  )

  /** `listo` puede depender del resultado (descartar: si el aviso salió o no). */
  function correr(
    donde: Donde,
    accion: () => Promise<Resultado>,
    listo: string | ((r: Extract<Resultado, { ok: true }>) => string)
  ) {
    setError(null)
    setAviso(null)
    empezar(async () => {
      const r = await accion()
      if (!r.ok) {
        setError({ donde, texto: r.error })
        return
      }
      setHecho(typeof listo === 'string' ? listo : listo(r))
      if (r.aviso) setAviso(r.aviso)
      router.refresh()
    })
  }

  const mensajes = (
    <div aria-live="polite">
      {hecho && <p className="mt-4 text-sm text-texto">{hecho}</p>}
      {aviso && <p className="mt-2 text-sm text-acento">{aviso}</p>}
      {falloWhatsApp && <div className="mt-3">{escribirleYo}</div>}
    </div>
  )

  // Resuelta (o recién resuelta, mientras llega el refresco): solo el resultado.
  if (!pendiente || hecho) return mensajes

  const errorEn = (donde: Donde) =>
    error?.donde === donde && (
      <p role="alert" className="text-sm text-peligro">
        {error.texto}
      </p>
    )

  const coroElegido = coros.some((c) => c.id === coroId) ? coroId : (coros[0]?.id ?? '')
  const nombreElegido = coros.find((c) => c.id === coroElegido)?.nombre ?? ''

  /** Bajo un botón desactivado por falta de correo: dice por qué. */
  const faltaCorreo = !tieneCorreo && (
    <p id="falta-correo-motivo" className="text-sm text-texto-tenue">
      Primero agrega el correo, arriba.
    </p>
  )

  const sumar = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        correr(
          'sumar',
          () => sumarComoMiembro({ solicitudId, coroId: coroElegido }),
          `Listo: invitación de miembro enviada para ${nombreElegido}.`
        )
      }}
      className="flex flex-col gap-3"
    >
      <p className="max-w-prose text-sm text-texto-tenue">
        Le llega una invitación para entrar como miembro del coro que elijas.
      </p>
      <Campo id="sumar-coro" etiqueta="Coro">
        <select
          id="sumar-coro"
          value={coroElegido}
          onChange={(e) => setCoroId(e.target.value)}
          disabled={ocupado || coros.length === 0}
          className={`${campo} cursor-pointer disabled:cursor-default`}
        >
          {coros.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <button
        type="submit"
        disabled={ocupado || !tieneCorreo || !coroElegido}
        aria-describedby={tieneCorreo ? undefined : 'falta-correo-motivo'}
        className={clasesBotonIcono('lleno', 'w-full text-sm')}
      >
        Sumar como miembro
      </button>
      {faltaCorreo}
      {errorEn('sumar')}
    </form>
  )

  const crear = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        correr(
          'crear',
          () => crearCoroDesdeSolicitud({ solicitudId, nombre, parroquia }),
          `Listo: se creó ${nombre.trim()} e invitamos a su director.`
        )
      }}
      className="flex flex-col gap-3"
    >
      <p className="max-w-prose text-sm text-texto-tenue">
        Se crea el coro y le llega una invitación para entrar como su director.
      </p>
      <Campo id="crear-nombre" etiqueta="Nombre del coro">
        <input
          id="crear-nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          disabled={ocupado}
          className={campo}
        />
      </Campo>
      <Campo id="crear-parroquia" etiqueta="Parroquia" opcional>
        <input
          id="crear-parroquia"
          value={parroquia}
          onChange={(e) => setParroquia(e.target.value)}
          disabled={ocupado}
          className={campo}
        />
      </Campo>
      <button
        type="submit"
        disabled={ocupado || !tieneCorreo || nombre.trim() === ''}
        aria-describedby={tieneCorreo ? undefined : 'falta-correo-motivo'}
        className={clasesBotonIcono('lleno', 'w-full text-sm')}
      >
        Crear coro e invitar
      </button>
      {faltaCorreo}
      {errorEn('crear')}
    </form>
  )

  const descartar = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        // Dos pasos: descartar cierra la solicitud y no tiene vuelta atrás.
        if (!confirmando) {
          setConfirmando(true)
          return
        }
        const conAviso = ventana.abierta && avisar
        setFalloWhatsApp(false)
        correr(
          'descartar',
          async () => {
            const r = await descartarSolicitud({ solicitudId, nota, avisar: conAviso })
            if (!r.ok) return r
            if (r.whatsapp !== 'fallo') return { ok: true, enviado: r.whatsapp === 'enviado' }
            setFalloWhatsApp(true)
            return { ok: true, aviso: 'No se pudo avisarle por WhatsApp.' }
          },
          (r) => (r.enviado ? 'Solicitud descartada. Le avisamos por WhatsApp.' : 'Solicitud descartada.')
        )
      }}
      className="flex flex-col gap-3"
    >
      <p className="max-w-prose text-sm text-texto-tenue">
        Se cierra sin invitar.{' '}
        {ventana.abierta && avisar ? 'Le avisaremos por WhatsApp.' : 'No se le avisa a la persona.'}
      </p>
      {ventana.abierta && ventana.hasta ? (
        <div className="flex flex-col gap-2">
          <label className="tactil flex min-h-11 cursor-pointer items-center gap-3 text-sm text-texto">
            <input
              type="checkbox"
              checked={avisar}
              onChange={(e) => {
                setAvisar(e.target.checked)
                setConfirmando(false)
              }}
              disabled={ocupado}
              className="size-5 shrink-0 cursor-pointer accent-[var(--color-acento)]"
            />
            <span>
              Avisarle por WhatsApp
              <span className="text-texto-tenue"> · hasta las {horaDelCoro(ventana.hasta)}</span>
            </span>
          </label>
          {avisar && (
            <blockquote className="max-w-prose border-l border-borde-fuerte pl-3 text-sm text-texto-tenue">
              {textoAviso}
            </blockquote>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="max-w-prose text-sm text-texto-tenue">
            Pasaron más de 24 h desde su último mensaje; WhatsApp ya no deja escribirle desde aquí.
          </p>
          {escribirleYo}
        </div>
      )}
      <Campo id="descartar-nota" etiqueta="Nota para ti" opcional>
        <textarea
          id="descartar-nota"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          disabled={ocupado}
          rows={2}
          maxLength={500}
          className={`${campo} py-2.5`}
        />
      </Campo>
      {confirmando ? (
        <div role="alert" className="flex flex-col gap-2 rounded-[14px] border border-peligro/50 p-3">
          <p className="text-sm text-texto">
            ¿Descartar la solicitud de {nombrePersona}?{' '}
            {ventana.abierta && avisar ? 'Le escribiremos por WhatsApp.' : 'No se le avisará.'} No se puede deshacer.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmando(false)}
              disabled={ocupado}
              className={clasesBotonIcono('borde', 'w-full text-sm')}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={ocupado}
              className={clasesBotonIcono('borde', 'w-full text-sm !border-peligro/60 !text-peligro')}
            >
              Sí, descartar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="submit"
          disabled={ocupado}
          className={clasesBotonIcono('borde', 'w-full text-sm !text-peligro')}
        >
          Descartar solicitud
        </button>
      )}
      {errorEn('descartar')}
    </form>
  )

  const paneles: Record<Salida, { etiqueta: string; contenido: ReactNode }> = {
    crear: { etiqueta: 'Crear coro', contenido: crear },
    sumar: { etiqueta: 'Sumar a un coro', contenido: sumar },
    descartar: { etiqueta: 'Descartar', contenido: descartar },
  }
  const orden: Salida[] = rolDeclarado === 'director' ? ['crear', 'sumar', 'descartar'] : ['sumar', 'crear', 'descartar']

  return (
    <div className={ocupado ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      {mensajes}

      {!tieneCorreo && (
        <section
          aria-labelledby="correo-titulo"
          className="mt-5 rounded-[18px] border border-acento/50 bg-superficie p-4"
        >
          <h2 id="correo-titulo" className="text-base font-bold text-texto">
            Falta el correo
          </h2>
          <p className="mt-1 max-w-prose text-sm text-texto-tenue">
            Dijo que no tiene. Pídeselo por WhatsApp y agrégalo para poder invitarlo.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              // Sin `correr`: guardar el correo no resuelve la solicitud, las
              // demás acciones siguen a la vista tras el refresco.
              setError(null)
              empezar(async () => {
                const r = await agregarCorreo({ solicitudId, email: correo })
                if (!r.ok) {
                  setError({ donde: 'correo', texto: r.error })
                  return
                }
                setCorreo('')
                router.refresh()
              })
            }}
            className="mt-3 flex flex-col gap-3"
          >
            <Campo id="correo-persona" etiqueta="Correo">
              <input
                id="correo-persona"
                type="email"
                inputMode="email"
                autoComplete="off"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                disabled={ocupado}
                placeholder="correo@ejemplo.com"
                className={campo}
              />
            </Campo>
            <button
              type="submit"
              disabled={ocupado || correo.trim() === ''}
              className={clasesBotonIcono('lleno', 'w-full text-sm')}
            >
              Guardar correo
            </button>
            {errorEn('correo')}
          </form>
        </section>
      )}

      <section aria-labelledby="salida-titulo" className="mt-8">
        <TituloSeccion id="salida-titulo">Qué hacer</TituloSeccion>
        <div
          role="group"
          aria-label="Qué hacer con la solicitud"
          className="mt-3 grid grid-cols-3 gap-1 rounded-full border border-borde-fuerte bg-superficie p-1"
        >
          {orden.map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={salida === o}
              onClick={() => {
                setSalida(o)
                setError(null)
                setConfirmando(false)
              }}
              className={`tactil inline-flex min-h-11 items-center justify-center rounded-full px-2 text-[12.5px] font-bold transition-colors ${
                salida === o
                  ? o === 'descartar'
                    ? 'bg-peligro/15 text-peligro'
                    : 'bg-acento text-sobre-acento'
                  : 'text-texto-tenue hover:text-texto'
              }`}
            >
              {paneles[o].etiqueta}
            </button>
          ))}
        </div>
        <div className="mt-4">{paneles[salida].contenido}</div>
      </section>
    </div>
  )
}

/** Un campo con su etiqueta visible arriba (el placeholder desaparece al escribir). */
function Campo({
  id,
  etiqueta,
  opcional,
  children,
}: {
  id: string
  etiqueta: string
  opcional?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-texto-tenue">
        {etiqueta}
        {opcional && <span className="text-texto-tenue/70"> · opcional</span>}
      </label>
      {children}
    </div>
  )
}
