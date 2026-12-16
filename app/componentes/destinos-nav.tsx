'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

export type DestinoNav = {
  href: string
  texto: string
  icono: ReactNode
  /** Activo solo en la ruta exacta (Inicio es `/`, prefijo de todo). */
  exacto?: boolean
  /** Otras rutas en las que este destino cuenta como «dónde estás». */
  tambien?: string[]
}

function esActivo(aqui: string, d: DestinoNav): boolean {
  const bajo = (ruta: string) => aqui === ruta || aqui.startsWith(ruta + '/')
  // `tambien` vale también para un destino exacto: la portada del miembro
  // Fácil es «Mi misa», pero en Misas sigue siendo su casa.
  if (d.exacto) return aqui === d.href || (d.tambien ?? []).some(bajo)
  return bajo(d.href) || (d.tambien ?? []).some(bajo)
}

/**
 * Es de cliente por una sola razón: marcar dónde estás parado.
 *
 * Dirección Escenario (2026-12-16): el lugar activo es una pastilla llena
 * (`bg-superficie` + texto acento + peso bold), una forma y no solo color;
 * cada destino es un objetivo de al menos 44 px con su texto siempre visible.
 */
export default function DestinosNav({ destinos }: { destinos: DestinoNav[] }) {
  const aqui = usePathname()

  return (
    <nav
      aria-label="Secciones"
      className="barra-nav fixed inset-x-0 bottom-0 z-(--z-cabecera) border-t border-borde bg-fondo pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex h-[4.5rem] w-full max-w-2xl items-center gap-1 px-2 pt-1.5">
        {destinos.map((d) => {
          const activo = esActivo(aqui, d)
          return (
            <li key={d.href} className="flex h-full flex-1 items-center">
              <Link
                href={d.href}
                // Precarga la ruta (datos incluidos) apenas se abre la app. La
                // RTT al servidor es de ~140 ms: sin esto, cada toque en la
                // barra espera un viaje completo (2026-11-20).
                prefetch
                aria-current={activo ? 'page' : undefined}
                className={`tactil flex min-h-11 w-full flex-col items-center justify-center gap-0.5 rounded-xl text-xs transition-colors ${
                  activo
                    ? 'bg-superficie font-bold text-acento'
                    : 'font-semibold text-texto-tenue hover:text-texto'
                }`}
              >
                {d.icono}
                {d.texto}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
