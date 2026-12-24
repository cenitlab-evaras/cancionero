'use client'

import { useState, useTransition } from 'react'
import { compartirWidget, quitarWidget } from './acciones'
import { IconoCerrar } from '@/app/componentes/iconos'

export default function AccionesWidget({
  id,
  compartido,
  puedeCompartir,
}: {
  id: string
  compartido: boolean
  puedeCompartir: boolean
}) {
  const [pendiente, iniciar] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const correr = (f: () => Promise<{ ok: boolean; error?: string }>) =>
    iniciar(async () => {
      const r = await f()
      setError(r.ok ? null : (r.error ?? 'Algo falló.'))
    })

  return (
    <div className="mt-2 flex flex-col items-end gap-1">
      <span className="flex gap-1">
        {puedeCompartir && (
          <button
            type="button"
            disabled={pendiente}
            onClick={() => correr(() => compartirWidget(id, !compartido))}
            className="tactil min-h-9 rounded-full border border-borde-fuerte px-3 text-[12px] font-bold text-texto"
          >
            {compartido ? 'Dejar de compartir' : 'Compartir con el coro'}
          </button>
        )}
      </span>
      {error && <span className="text-[12px] text-peligro">{error}</span>}
    </div>
  )
}

/** La X de la esquina: quita el widget (el dueño, 2026-12-24). */
export function QuitarWidget({ id, titulo }: { id: string; titulo: string }) {
  const [pendiente, iniciar] = useTransition()
  return (
    <button
      type="button"
      disabled={pendiente}
      onClick={() => iniciar(async () => void (await quitarWidget(id)))}
      aria-label={`Quitar ${titulo}`}
      className="tactil -mr-2 grid size-10 shrink-0 place-items-center rounded-full text-texto-tenue hover:text-texto disabled:opacity-40"
    >
      <IconoCerrar tamano={16} />
    </button>
  )
}
