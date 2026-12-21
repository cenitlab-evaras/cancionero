'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { agregarCorreo, crearCoroDesdeSolicitud, descartarSolicitud, sumarComoMiembro } from '../acciones'
import TituloSeccion from '@/app/componentes/titulo-seccion'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'

type Donde = 'sumar' | 'crear' | 'descartar' | 'correo'

type Resultado = { ok: true; aviso?: string } | { ok: false; error: string }

const campo =
  'tactil rounded-[14px] border border-borde-fuerte bg-superficie px-3.5 text-base text-texto placeholder:text-texto-tenue focus:border-acento disabled:opacity-40'

/**
 * Las tres salidas de una solicitud (§5): sumar como miembro, crear coro nuevo
 * o descartar. Queda montada también cuando la solicitud ya se resolvió, para
 * que el resultado (o el aviso de que el correo no salió) siga a la vista
 * después del refresco.
 *
 * La acción que calza con el rol declarado va primero y llena: quien dirige un
 * coro suele querer uno propio; los demás, sumarse a uno.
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
}: {
  solicitudId: string
  pendiente: boolean
  tieneCorreo: boolean
  rolDeclarado: string | null
  coros: { id: string; nombre: string }[]
  coroPorDefecto: string
  coroNombre: string
  parroquia: string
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

  function correr(donde: Donde, accion: () => Promise<Resultado>, listo: string) {
    setError(null)
    setAviso(null)
    empezar(async () => {
      const r = await accion()
      if (!r.ok) {
        setError({ donde, texto: r.error })
        return
      }
      setHecho(listo)
      if (r.aviso) setAviso(r.aviso)
      router.refresh()
    })
  }

  const mensajes = (
    <div aria-live="polite">
      {hecho && <p className="mt-4 text-sm text-texto">{hecho}</p>}
      {aviso && <p className="mt-2 text-sm text-acento">{aviso}</p>}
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
  const primeroCrear = rolDeclarado === 'director'

  const sumar = (
    <section key="sumar" aria-labelledby="sumar-titulo" className="mt-8">
      <TituloSeccion id="sumar-titulo">Sumar como miembro</TituloSeccion>
      <p className="mt-1 max-w-prose text-sm text-texto-tenue">
        Le llega una invitación para entrar como miembro del coro que elijas.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          correr(
            'sumar',
            () => sumarComoMiembro({ solicitudId, coroId: coroElegido }),
            `Listo: invitación de miembro enviada para ${nombreElegido}.`
          )
        }}
        className="mt-3 flex flex-col gap-2"
      >
        <select
          value={coroElegido}
          onChange={(e) => setCoroId(e.target.value)}
          disabled={ocupado || coros.length === 0}
          aria-label="Coro al que se suma"
          className={`${campo} cursor-pointer disabled:cursor-default`}
        >
          {coros.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={ocupado || !tieneCorreo || !coroElegido}
          className={clasesBotonIcono(primeroCrear ? 'borde' : 'lleno', 'w-full text-sm')}
        >
          Sumar como miembro
        </button>
        {errorEn('sumar')}
      </form>
    </section>
  )

  const crear = (
    <section key="crear" aria-labelledby="crear-titulo" className="mt-8">
      <TituloSeccion id="crear-titulo">Crear coro nuevo</TituloSeccion>
      <p className="mt-1 max-w-prose text-sm text-texto-tenue">
        Se crea el coro y le llega una invitación para entrar como su director.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          correr(
            'crear',
            () => crearCoroDesdeSolicitud({ solicitudId, nombre, parroquia }),
            `Listo: se creó ${nombre.trim()} e invitamos a su director.`
          )
        }}
        className="mt-3 flex flex-col gap-2"
      >
        <input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          disabled={ocupado}
          placeholder="Nombre del coro"
          aria-label="Nombre del coro nuevo"
          className={campo}
        />
        <input
          value={parroquia}
          onChange={(e) => setParroquia(e.target.value)}
          disabled={ocupado}
          placeholder="Parroquia (opcional)"
          aria-label="Parroquia del coro nuevo"
          className={campo}
        />
        <button
          type="submit"
          disabled={ocupado || !tieneCorreo || nombre.trim() === ''}
          className={clasesBotonIcono(primeroCrear ? 'lleno' : 'borde', 'w-full text-sm')}
        >
          Crear coro e invitar
        </button>
        {errorEn('crear')}
      </form>
    </section>
  )

  return (
    <div className={ocupado ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      {mensajes}

      {!tieneCorreo && (
        <section aria-labelledby="correo-titulo" className="mt-6">
          <TituloSeccion id="correo-titulo">Falta el correo</TituloSeccion>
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
            className="mt-3 flex flex-col gap-2"
          >
            <input
              type="email"
              inputMode="email"
              autoComplete="off"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              disabled={ocupado}
              placeholder="correo@ejemplo.com"
              aria-label="Correo de la persona"
              className={campo}
            />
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

      {primeroCrear ? [crear, sumar] : [sumar, crear]}

      <section aria-labelledby="descartar-titulo" className="mt-8 border-t border-borde pt-6">
        <TituloSeccion id="descartar-titulo">Descartar</TituloSeccion>
        <p className="mt-1 max-w-prose text-sm text-texto-tenue">
          No se le avisa a la persona. La nota es solo para ti.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            correr('descartar', () => descartarSolicitud({ solicitudId, nota }), 'Solicitud descartada.')
          }}
          className="mt-3 flex flex-col gap-2"
        >
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            disabled={ocupado}
            rows={2}
            maxLength={500}
            placeholder="Nota (opcional)"
            aria-label="Nota para descartar"
            className={`${campo} py-2.5`}
          />
          <button
            type="submit"
            disabled={ocupado}
            className={clasesBotonIcono('borde', 'w-full text-sm !text-peligro')}
          >
            Descartar solicitud
          </button>
          {errorEn('descartar')}
        </form>
      </section>
    </div>
  )
}
