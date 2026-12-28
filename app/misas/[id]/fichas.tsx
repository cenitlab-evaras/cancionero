'use client'

import type { ReactNode } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { IconoAgregar } from '@/app/componentes/iconos'
import { useAccionesCelebracion } from './acciones-celebracion'
import { cambiarPestana } from './pestanas'

/**
 * Las fichas bajo el título (dirección C, 2026-12-25): lugar, coro,
 * complejidad y quién va, con su texto. Reemplazan a los cinco íconos mudos de
 * `ContextoMisa`.
 *
 * Todas del MISMO tamaño, peso y color (corrección del dueño: «muy grande,
 * desproporcionado»): 28 px de alto, texto de 13 en tenue, ícono de 14. Las que
 * hacen algo se distinguen por el subrayado o el «+», no por ser más grandes o
 * más claras. El objetivo táctil de 44 px lo pone un `::after` que sobresale.
 */
export const FICHA =
  // 2026-12-27 · Sin borde: texto tenue con su ícono, en una sola línea («muy
  // lleno de info»). Las que hacen algo siguen con subrayado o «+».
  'inline-flex h-7 max-w-full items-center gap-1.5 text-[0.8125rem] text-texto-tenue'

const TOCABLE =
  "relative transition-colors hover:text-texto after:absolute after:-inset-x-0.5 after:-inset-y-2 after:content-['']"

export function Ficha({ icono, children, titulo }: { icono: ReactNode; children: ReactNode; titulo?: string }) {
  return (
    <li className={FICHA} title={titulo}>
      {icono}
      <span className="truncate">{children}</span>
    </li>
  )
}

/** «+ Agregar lugar»: solo para el director, abre el mismo diálogo que «⋯». */
export function FichaAgregarLugar() {
  const { puedeEditar, abrirLugar } = useAccionesCelebracion()
  if (!puedeEditar) return null
  return (
    <li>
      <button type="button" onClick={abrirLugar} className={cn(FICHA, TOCABLE)}>
        <IconoAgregar tamano={14} />
        <span className="underline underline-offset-[3px]">Agregar lugar</span>
      </button>
    </li>
  )
}

/** La ficha de Quién va lleva a su pestaña. */
export function FichaQuienVa({ children, etiqueta }: { children: ReactNode; etiqueta: string }) {
  const params = useSearchParams()
  const ruta = usePathname()
  return (
    <li>
      <button
        type="button"
        aria-label={etiqueta}
        onClick={() => {
          cambiarPestana('quien', params, ruta)
          document.getElementById('pestanas-celebracion')?.scrollIntoView({ block: 'nearest' })
        }}
        className={cn(FICHA, TOCABLE)}
      >
        {children}
      </button>
    </li>
  )
}
