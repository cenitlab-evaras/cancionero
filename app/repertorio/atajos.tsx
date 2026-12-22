'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Los atajos a cada momento del repertorio (2026-11-19, «una sola pantalla de
 * Canciones»). Una fila de chips que salta a la sección `#momento-<codigo>`; se
 * dibujan SOLO en la vista «Por momento» y con las secciones que realmente se
 * ven (las vacías no llegan acá: `repertorioPorMomento` no las devuelve).
 *
 * 2026-12-21: además marca el momento que se está leyendo al hacer scroll y lo
 * trae a la vista dentro de la fila (antes era estática y no acompañaba).
 * El momento activo es la última sección cuyo título ya pasó bajo el bloque
 * pegajoso (≈ el `scroll-mt-48` de las secciones, 192 px).
 */
const BORDE = 200

export default function Atajos({
  momentos,
  className = '',
}: {
  momentos: { codigo: string; nombre: string }[]
  className?: string
}) {
  const [activo, setActivo] = useState<string | null>(momentos[0]?.codigo ?? null)
  const fila = useRef<HTMLElement>(null)

  useEffect(() => {
    let pendiente = false
    const medir = () => {
      pendiente = false
      let actual = momentos[0]?.codigo ?? null
      for (const m of momentos) {
        const el = document.getElementById(`momento-${m.codigo}`)
        if (el && el.getBoundingClientRect().top <= BORDE) actual = m.codigo
      }
      // Al fondo de la página, la última sección corta nunca llega al borde.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        actual = momentos[momentos.length - 1]?.codigo ?? actual
      }
      setActivo(actual)
    }
    const alScroll = () => {
      if (!pendiente) {
        pendiente = true
        requestAnimationFrame(medir)
      }
    }
    medir()
    window.addEventListener('scroll', alScroll, { passive: true })
    window.addEventListener('resize', alScroll)
    return () => {
      window.removeEventListener('scroll', alScroll)
      window.removeEventListener('resize', alScroll)
    }
  }, [momentos])

  // Trae el chip activo a la vista dentro de la fila, sin mover la página.
  useEffect(() => {
    const nav = fila.current
    const chip = nav?.querySelector<HTMLElement>(`[data-momento="${activo}"]`)
    if (!nav || !chip) return
    const izq = chip.offsetLeft - nav.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2
    nav.scrollTo({ left: Math.max(0, izq), behavior: 'smooth' })
  }, [activo])

  if (momentos.length === 0) return null

  return (
    <nav
      ref={fila}
      aria-label="Ir a un momento"
      className={`-ml-2 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {momentos.map((m) => {
        const esActivo = m.codigo === activo
        return (
          <a
            key={m.codigo}
            data-momento={m.codigo}
            href={`#momento-${m.codigo}`}
            aria-current={esActivo ? 'location' : undefined}
            className={`tactil flex min-h-11 shrink-0 items-center px-2 text-sm transition-colors hover:text-texto ${
              esActivo ? 'font-semibold text-texto' : 'text-texto-tenue'
            }`}
          >
            {m.nombre}
          </a>
        )
      })}
    </nav>
  )
}
