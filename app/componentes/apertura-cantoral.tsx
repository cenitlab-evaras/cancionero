'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

/**
 * La apertura de la app (2026-12-16, elegida por el dueño: variante B de la
 * maqueta `.maqueta/apertura-cruz.html`, a 3.2 s): el isotipo oficial de
 * Cenit Lab —dos arcos, oro #C6A35B y azul #8FA8CE, que convergen en el punto
 * cenit— sube despacio; al encontrarse se enciende el cenit y aparece la cruz
 * en ese punto; después entran «CantaCenit» y el coro. Al pie, la firma
 * «powered by Cenit Lab».
 *
 * Se muestra UNA vez por teléfono (`localStorage`), no en cada arranque
 * (auditoría UX 2026-12-25: la PWA abre en frío cada vez y el músico la abre
 * para tocar). Un toque la salta. Mientras se ve, lo de abajo queda `inert`:
 * ni foco ni lector de pantalla sobre lo que no se ve. Con
 * `prefers-reduced-motion` se ve el cuadro final sin movimientos y dura menos
 * (1,2 s).
 */
const ESPERA_MS = 5000
const ESPERA_REDUCIDA_MS = 1200
const SALIDA_MS = 220

const CLAVE = 'cantoral-apertura'

export default function AperturaCantoral() {
  // `false` en servidor y primer render del cliente: no dibuja nada hasta decidir.
  const [visible, setVisible] = useState(false)
  const [saliendo, setSaliendo] = useState(false)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reducido = useRef(false)
  const capa = useRef<HTMLDivElement>(null)

  function programarSalida() {
    if (temporizador.current) clearTimeout(temporizador.current)
    const espera = reducido.current ? ESPERA_REDUCIDA_MS : ESPERA_MS
    temporizador.current = setTimeout(() => {
      setSaliendo(true)
      temporizador.current = setTimeout(() => setVisible(false), SALIDA_MS)
    }, espera)
  }

  useEffect(() => {
    let yaAbrio = false
    try {
      yaAbrio = localStorage.getItem(CLAVE) !== null
    } catch {
      /* sin almacenamiento: se muestra igual; solo se repite al navegar */
    }
    if (yaAbrio) return
    // 2026-12-27 · Un enlace compartido (canto, misa o cancionero) se abre
    // directo en lo que se mandó: quien lo recibe viene a leer, no a conocer
    // la app. No se marca como vista: si después entra a la app, la ve.
    if (/^\/(compartido|c)\//.test(window.location.pathname)) return
    reducido.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    // La bandera se escribe al disparar el temporizador y no antes: en
    // StrictMode (dev) el primer montaje se limpia y el segundo, que todavía
    // no ve la bandera, es el que muestra la apertura.
    const arranque = setTimeout(() => {
      try {
        localStorage.setItem(CLAVE, '1')
      } catch {
        /* sin almacenamiento */
      }
      setVisible(true)
      programarSalida()
    }, 0)
    return () => clearTimeout(arranque)
  }, [])

  // Lo de abajo, inerte mientras la apertura tapa la pantalla.
  useEffect(() => {
    if (!visible) return
    const propia = capa.current
    const hermanos = Array.from(document.body.children).filter(
      (n): n is HTMLElement => n instanceof HTMLElement && n !== propia && !n.contains(propia)
    )
    hermanos.forEach((n) => (n.inert = true))
    return () => hermanos.forEach((n) => (n.inert = false))
  }, [visible])

  if (!visible) return null

  // Un toque la salta: el que abre la app para tocar no espera.
  function saltar() {
    if (saliendo) return
    if (temporizador.current) clearTimeout(temporizador.current)
    setSaliendo(true)
    temporizador.current = setTimeout(() => setVisible(false), SALIDA_MS)
  }

  return (
    <div
      ref={capa}
      aria-hidden
      role="presentation"
      onPointerDown={saltar}
      className={`fixed inset-0 z-(--z-apertura) bg-fondo transition-opacity duration-200 ease-out ${
        saliendo ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="grid h-full place-items-center">
        <button
          type="button"
          tabIndex={-1}
          className="flex min-h-11 flex-col items-center px-6 outline-none"
        >
          {/* Isotipo oficial de Cenit Lab (marca-cenitlab · isotipo.svg). Los
              trazos son las curvas cúbicas exactas del símbolo. */}
          <svg
            viewBox="0 0 120 120"
            fill="none"
            aria-hidden
            className="h-[190px] w-[190px] overflow-visible"
          >
            <defs>
              <linearGradient id="apertura-zenith" x1="52" y1="20" x2="68" y2="20" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#D8B86E" />
                <stop offset="1" stopColor="#A6BEDE" />
              </linearGradient>
              <radialGradient id="apertura-glow" cx="0.5" cy="0.5" r="0.5">
                <stop offset="0" stopColor="#C6A35B" stopOpacity="0.45" />
                <stop offset="1" stopColor="#C6A35B" stopOpacity="0" />
              </radialGradient>
            </defs>
            <g className="apertura-cenit">
              <circle cx="60" cy="20" r="18" fill="url(#apertura-glow)" />
            </g>
            <path
              className="apertura-arco"
              pathLength={1}
              d="M28 98 C 33 54, 50 30, 60 22"
              stroke="#C6A35B"
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            <path
              className="apertura-arco"
              pathLength={1}
              d="M92 98 C 87 54, 70 30, 60 22"
              stroke="#8FA8CE"
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            <g className="apertura-cenit">
              <circle cx="60" cy="20" r="10.5" stroke="#C6A35B" strokeWidth="1.4" opacity="0.4" />
              <circle cx="60" cy="20" r="6" fill="url(#apertura-zenith)" />
              <circle cx="58" cy="18" r="1.8" fill="#FBF6EA" opacity="0.9" />
            </g>
            {/* La cruz toma el color del tema: crema sobre el fondo oscuro y el
                halo hondo sobre el papel claro (en crema no se veía). */}
            <g className="apertura-cruz text-[#FBF6EA] claro:text-acento">
              <path d="M60 -8 V 38" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M47 8 H 73" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </g>
          </svg>

          <span className="apertura-marca mt-1 text-center">
            {/* El logotipo: «Canta» en el oro y «Cenit» en el azul de los arcos
                (como CENIT LAB). En el tema claro, el oro hondo del acento. */}
            <span className="block text-[30px] leading-none font-extrabold tracking-[-0.035em]">
              <span className="text-[#C6A35B] claro:text-acento">Canta</span>
              <span className="text-[#8FA8CE] claro:text-[#4F6E9C]">Cenit</span>
            </span>
            <span className="mt-2.5 block text-[12px] font-bold tracking-[0.16em] text-texto-tenue uppercase">
              Coro San José de la Familia
            </span>
          </span>
        </button>
      </div>

      <div className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+24px)] flex flex-col items-center gap-1">
        <span className="text-[12px] text-texto-tenue">powered by</span>
        {/* Dos versiones del logo oficial: la clara para el tema oscuro y la
            oscura para el claro, según `data-tema` (como el pie de Entrar). */}
        <Image
          src="/cenitlab/logo-horizontal-rev-1120.png"
          alt="Cenit Lab"
          width={1120}
          height={340}
          className="h-5 w-auto claro:hidden"
        />
        <Image
          src="/cenitlab/logo-horizontal-1120.png"
          alt="Cenit Lab"
          width={1120}
          height={340}
          className="hidden h-5 w-auto claro:block"
        />
      </div>
    </div>
  )
}
