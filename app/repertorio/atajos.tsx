'use client'

import { useEffect, useRef, useState } from 'react'
import { momentoActivo } from '@/lib/motores/cabecera-repertorio'

/**
 * Los atajos a cada momento del repertorio: una fila de fichas que salta a la
 * sección `#momento-<codigo>`. Solo en «Por momento» y solo con las secciones
 * que se ven (`repertorioPorMomento` no devuelve las vacías).
 *
 * 2026-12-27 · Rediseño de la cabecera: dejaron de compartir fila con el
 * conmutador de vista (se leían como más pestañas del mismo nivel) y son
 * fichas como las de la celebración —todas iguales: 28 px, texto de 13, en
 * tenue—. La activa se distingue por fondo y texto pleno, nunca por el ámbar,
 * que en esta pantalla es de la barra de abajo. Sin JS siguen siendo anclas.
 *
 * Marca el momento que se está leyendo al hacer scroll y lo trae a la vista
 * dentro de la fila. El borde se mide contra el bloque pegajoso real
 * (`[data-cabecera-repertorio]`), no contra un número fijo.
 */
const FICHA =
  "relative inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[0.8125rem] whitespace-nowrap transition-colors after:absolute after:-inset-x-0.5 after:-inset-y-2 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento"
const INACTIVA = 'border-borde text-texto-tenue hover:border-borde-fuerte hover:text-texto'
const ACTIVA = 'border-borde-fuerte bg-superficie-alta font-semibold text-texto'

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
      const cabecera = document.querySelector('[data-cabecera-repertorio]')
      const borde = (cabecera?.getBoundingClientRect().bottom ?? 145) + 24
      const alFondo = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      setActivo(
        momentoActivo(
          momentos.map((m) => ({
            codigo: m.codigo,
            top: document.getElementById(`momento-${m.codigo}`)?.getBoundingClientRect().top ?? null,
          })),
          borde,
          alFondo
        )
      )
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

  // Trae la ficha activa a la vista dentro de la fila, sin mover la página.
  useEffect(() => {
    const nav = fila.current
    const chip = nav?.querySelector<HTMLElement>(`[data-momento="${activo}"]`)
    if (!nav || !chip || nav.scrollWidth <= nav.clientWidth) return
    const izq = chip.offsetLeft - nav.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2
    nav.scrollTo({ left: Math.max(0, izq), behavior: 'smooth' })
  }, [activo])

  if (momentos.length === 0) return null

  return (
    <nav
      ref={fila}
      aria-label="Ir a un momento"
      // En el teléfono, una fila que se desliza (con el borde derecho
      // desvanecido para que se note que sigue); en el computador entran todas
      // en dos líneas, que con el mouse deslizar de lado no se descubre.
      className={`-mx-4 flex gap-1.5 overflow-x-auto py-2 pr-8 pl-4 [scrollbar-width:none] [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {momentos.map((m) => {
        const esActivo = m.codigo === activo
        return (
          <a
            key={m.codigo}
            data-momento={m.codigo}
            href={`#momento-${m.codigo}`}
            aria-current={esActivo ? 'location' : undefined}
            className={`${FICHA} ${esActivo ? ACTIVA : INACTIVA}`}
          >
            {m.nombre}
          </a>
        )
      })}
    </nav>
  )
}
