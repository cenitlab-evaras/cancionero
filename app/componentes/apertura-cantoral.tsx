'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

/**
 * La apertura de la app (2026-12-16), como la de PulsoCenit: al abrir en frío
 * se ve el escudo del coro con un halo que se traza alrededor y el nombre
 * «Cantoral». Se muestra una vez por sesión de pestaña (`sessionStorage`), así
 * navegar entre pantallas no la repite. Un toque la hace latir de nuevo.
 *
 * Solo tokens y el logo del coro; con `prefers-reduced-motion` la regla global
 * deja el trazo entero al instante y la pantalla se desvanece igual.
 */
const TRAZO_MS = 700
const PAUSA_MS = 600
const SALIDA_MS = 200

const CLAVE = 'cantoral-apertura'

export default function AperturaCantoral() {
  // `false` en servidor y primer render del cliente: no dibuja nada hasta decidir.
  const [visible, setVisible] = useState(false)
  const [saliendo, setSaliendo] = useState(false)
  const [latido, setLatido] = useState(0)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)

  function programarSalida() {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => {
      setSaliendo(true)
      temporizador.current = setTimeout(() => setVisible(false), SALIDA_MS)
    }, TRAZO_MS + PAUSA_MS)
  }

  useEffect(() => {
    let yaAbrio = false
    try {
      yaAbrio = sessionStorage.getItem(CLAVE) !== null
    } catch {
      /* sin almacenamiento: se muestra igual; solo se repite al navegar */
    }
    if (yaAbrio) return
    // La bandera se escribe al disparar el temporizador y no antes: en
    // StrictMode (dev) el primer montaje se limpia y el segundo, que todavía
    // no ve la bandera, es el que muestra la apertura.
    const arranque = setTimeout(() => {
      try {
        sessionStorage.setItem(CLAVE, '1')
      } catch {
        /* sin almacenamiento */
      }
      setVisible(true)
      programarSalida()
    }, 0)
    return () => clearTimeout(arranque)
  }, [])

  if (!visible) return null

  function latir() {
    if (saliendo) return
    setLatido((n) => n + 1)
    programarSalida()
  }

  return (
    <div
      aria-hidden
      role="presentation"
      className={`fixed inset-0 z-(--z-apertura) bg-fondo transition-opacity duration-200 ease-out ${
        saliendo ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="grid h-full place-items-center">
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={latir}
          className="flex min-h-11 flex-col items-center outline-none"
        >
          <span key={latido} className="relative grid size-32 place-items-center">
            <svg viewBox="0 0 128 128" className="absolute inset-0 size-full -rotate-90" aria-hidden>
              <circle
                cx="64"
                cy="64"
                r="58"
                pathLength={1}
                className="trazo-apertura"
                fill="none"
                stroke="var(--color-acento)"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
            <Image
              src="/coros/san-jose-de-la-familia.png"
              alt=""
              width={104}
              height={104}
              priority
              className="rounded-full ring-1 ring-acento/40"
            />
          </span>
          <span
            key={`nombre-${latido}`}
            className="nombre-apertura mt-5 text-[1.5rem] leading-none font-extrabold tracking-[-0.03em]"
          >
            <span className="text-acento">Cantoral</span>
          </span>
          <span className="mt-2 text-[0.75rem] font-semibold tracking-[0.16em] text-texto-tenue uppercase">
            Coro San José de la Familia
          </span>
        </button>
      </div>
    </div>
  )
}
