'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { IconoBuscar } from '@/app/componentes/iconos'

/**
 * Búsqueda por título o autor (RF-02). El filtrado real lo hace el motor puro
 * en el servidor, que ignora acentos y mayúsculas; esto solo lleva el término
 * a la URL.
 *
 * Dirección Escenario (2026-12-18): el campo queda siempre a la vista, como en
 * la maqueta, en vez de esconderse detrás de una lupa. En «Por momento»
 * escribe `/repertorio?q=…`; en «Todas» mantiene `vista=todas` Y los filtros
 * que ya estaban elegidos.
 */
export type FiltrosDeTodas = {
  momento?: string
  estado?: string
  partitura?: string
  repetidas?: string
  solistas?: string
}

export default function Buscador({
  valorInicial,
  vista,
  filtros,
  className = 'mt-3',
}: {
  valorInicial: string
  className?: string
  vista?: 'todas'
  /** Los filtros de «Todas» ya elegidos, para reemitirlos con la búsqueda. */
  filtros?: FiltrosDeTodas
}) {
  const router = useRouter()
  const [valor, setValor] = useState(valorInicial)
  const [pendiente, iniciarTransicion] = useTransition()

  function buscar(termino: string) {
    setValor(termino)
    iniciarTransicion(() => {
      const p = new URLSearchParams()
      if (vista === 'todas') {
        p.set('vista', 'todas')
        if (filtros?.momento) p.set('momento', filtros.momento)
        if (filtros?.estado) p.set('estado', filtros.estado)
        if (filtros?.partitura) p.set('partitura', filtros.partitura)
        if (filtros?.repetidas) p.set('repetidas', filtros.repetidas)
        if (filtros?.solistas) p.set('solistas', filtros.solistas)
      }
      if (termino) p.set('q', termino)
      const qs = p.toString()
      router.replace(qs ? `/repertorio?${qs}` : '/repertorio')
    })
  }

  return (
    <>
      <label className={`${className} caja-campo flex h-12 items-center gap-2.5 rounded-2xl border border-borde-fuerte bg-superficie px-3.5`}>
        <IconoBuscar tamano={18} className="shrink-0 text-texto-tenue" />
        {/* `text-base`: con menos de 16 px, Safari de iPhone agranda la página
            al enfocar. */}
        <input
          type="search"
          value={valor}
          onChange={(e) => buscar(e.target.value)}
          placeholder="Buscar canción"
          aria-label="Buscar en las canciones por título, autor o número"
          className="min-w-0 flex-1 bg-transparent text-base text-texto outline-none placeholder:text-texto-tenue"
        />
      </label>
      {pendiente && <span className="sr-only">Buscando…</span>}
    </>
  )
}
