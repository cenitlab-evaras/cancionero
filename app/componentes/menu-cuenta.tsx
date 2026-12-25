'use client'

import Link from 'next/link'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import {
  EVENTO_CERRAR,
  tragarElClicQueSigue,
  useDisparadorFeedback,
} from './feedback/disparador-feedback'
import { IconoBandeja, IconoComentario, IconoGasto, IconoLista, IconoPerfil } from './iconos'

/**
 * El menú del avatar (comentarios con captura, 2026-12-22; maqueta v3, panel 1).
 *
 * Arriba, quién eres y en qué coro; después Mi perfil, Enviar comentario y,
 * para el admin, «Comentarios recibidos» con cuántos hay nuevos. Un punto en
 * el avatar le avisa al admin que hay nuevos sin abrir nada.
 *
 * «Enviar comentario» captura en `pointerdown`: el menú se cierra, se esperan
 * 180 ms y recién ahí se toma la foto (`abrirFeedback`). El menú y su velo
 * llevan `data-captura="no"` y el menú es `role="menu"`, así que tampoco
 * saldrían si se colaran.
 */
export default function MenuCuenta({
  inicial,
  nombre,
  linea,
  nuevos,
  solicitudes = 0,
  verSolicitudes = false,
  esAdmin,
}: {
  inicial: string
  nombre: string
  /** «Director · Coro San José de la Familia». */
  linea: string
  /** Comentarios nuevos (0 para quien no es admin). */
  nuevos: number
  /** Solicitudes del QR/bot que esperan (0 para quien no las resuelve). */
  solicitudes?: number
  verSolicitudes?: boolean
  esAdmin: boolean
}) {
  const avisos = [
    nuevos > 0 ? `${nuevos} ${nuevos === 1 ? 'comentario nuevo' : 'comentarios nuevos'}` : null,
    solicitudes > 0 ? `${solicitudes} ${solicitudes === 1 ? 'solicitud esperando' : 'solicitudes esperando'}` : null,
  ].filter(Boolean)
  const [abierto, setAbierto] = useState(false)
  const avatar = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const enviar = useDisparadorFeedback(() => avatar.current)

  function cerrar(devolverFoco: boolean) {
    setAbierto(false)
    if (devolverFoco) avatar.current?.focus()
  }

  function items(): HTMLElement[] {
    return Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
  }

  // Al abrir, el foco va a la primera opción.
  useEffect(() => {
    if (abierto) items()[0]?.focus()
  }, [abierto])

  // El disparador de comentarios pide cerrar todo antes de la foto.
  useEffect(() => {
    const alCerrar = () => setAbierto(false)
    window.addEventListener(EVENTO_CERRAR, alCerrar)
    return () => window.removeEventListener(EVENTO_CERRAR, alCerrar)
  }, [])

  const alTeclado = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      cerrar(true)
      return
    }
    if (e.key === 'Tab') {
      // El menú no atrapa el foco: Tab lo cierra y sigue su camino.
      setAbierto(false)
      return
    }
    const lista = items()
    if (lista.length === 0) return
    const actual = lista.indexOf(document.activeElement as HTMLElement)
    let siguiente: number | null = null
    if (e.key === 'ArrowDown') siguiente = (actual + 1) % lista.length
    else if (e.key === 'ArrowUp') siguiente = (actual - 1 + lista.length) % lista.length
    else if (e.key === 'Home') siguiente = 0
    else if (e.key === 'End') siguiente = lista.length - 1
    if (siguiente === null) return
    e.preventDefault()
    lista[siguiente].focus()
  })

  useEffect(() => {
    if (!abierto) return
    const escuchar = (e: KeyboardEvent) => alTeclado(e)
    document.addEventListener('keydown', escuchar)
    return () => document.removeEventListener('keydown', escuchar)
  }, [abierto])

  const opcion =
    'tactil flex min-h-12 w-full items-center gap-3 rounded-[10px] px-3 text-left text-base whitespace-nowrap text-texto hover:bg-superficie-alta focus-visible:bg-superficie-alta'

  return (
    <div className="relative">
      <button
        ref={avatar}
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? menuId : undefined}
        aria-label={avisos.length === 0 ? 'Tu cuenta' : `Tu cuenta. Hay ${avisos.join(' y ')}`}
        className="tactil relative grid size-11 shrink-0 place-items-center rounded-full border border-borde-fuerte bg-superficie text-[13px] font-bold text-texto"
      >
        {inicial}
        {avisos.length > 0 && (
          <span
            aria-hidden
            className="absolute top-0.5 right-0.5 size-2.5 rounded-full bg-acento outline-2 outline-fondo"
          />
        )}
      </button>

      {abierto && (
        <>
          {/* El velo: tocar afuera cierra. Nunca sale en una captura. */}
          <div
            data-captura="no"
            aria-hidden
            onPointerDown={() => {
              // El velo se va en este toque: su `click` caería en lo de abajo
              // (tocar el avatar para cerrar lo volvía a abrir).
              tragarElClicQueSigue()
              cerrar(false)
            }}
            className="fixed inset-0 z-(--z-modal) bg-velo"
          />
          <div
            data-captura="no"
            className="absolute top-full right-0 z-(--z-modal) mt-2 w-[min(17.25rem,calc(100vw-2rem))] rounded-[14px] border border-borde-fuerte bg-superficie p-1.5 shadow-[0_12px_32px_rgb(0_0_0/0.45)]"
          >
            <div className="mb-1 border-b border-borde px-3 pt-2.5 pb-3">
              <b className="block truncate text-[15px] text-texto">{nombre}</b>
              <span className="block truncate text-[13px] text-texto-tenue">{linea}</span>
            </div>
            <div ref={menu} id={menuId} role="menu" aria-label="Tu cuenta">
              <Link
                href="/mi-perfil"
                role="menuitem"
                tabIndex={-1}
                onClick={() => setAbierto(false)}
                className={opcion}
              >
                <IconoPerfil tamano={20} className="shrink-0 text-texto-tenue" />
                Mi perfil
              </Link>
              <button type="button" role="menuitem" tabIndex={-1} {...enviar} className={opcion}>
                <IconoComentario tamano={20} className="shrink-0 text-texto-tenue" />
                Enviar comentario
              </button>
              {esAdmin && (
                <Link
                  href="/feedback/recibidos"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => setAbierto(false)}
                  className={opcion}
                >
                  <IconoBandeja tamano={20} className="shrink-0 text-texto-tenue" />
                  Comentarios recibidos
                  {nuevos > 0 && (
                    <span className="ml-auto rounded-full bg-acento px-2 py-px text-[13px] font-bold text-sobre-acento tabular-nums">
                      {nuevos}
                      <span className="sr-only">{nuevos === 1 ? ' nuevo' : ' nuevos'}</span>
                    </span>
                  )}
                </Link>
              )}
              {verSolicitudes && (
                <Link
                  href="/admin/solicitudes"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => setAbierto(false)}
                  className={opcion}
                >
                  <IconoLista tamano={20} className="shrink-0 text-texto-tenue" />
                  Solicitudes
                  {solicitudes > 0 && (
                    <span className="ml-auto rounded-full bg-acento px-2 py-px text-[13px] font-bold text-sobre-acento tabular-nums">
                      {solicitudes}
                      <span className="sr-only">{' esperando'}</span>
                    </span>
                  )}
                </Link>
              )}
              {esAdmin && (
                <Link
                  href="/admin/ia"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => setAbierto(false)}
                  className={opcion}
                >
                  <IconoGasto tamano={20} className="shrink-0 text-texto-tenue" />
                  Gasto de IA
                </Link>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
