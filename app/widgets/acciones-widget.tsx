'use client'

import { useState, useTransition } from 'react'
import { compartirWidget, quitarWidget } from './acciones'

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
        <button
          type="button"
          disabled={pendiente}
          onClick={() => correr(() => quitarWidget(id))}
          aria-label="Quitar widget"
          className="tactil min-h-9 rounded-full border border-borde-fuerte px-3 text-[12px] font-bold text-texto-tenue"
        >
          Quitar
        </button>
      </span>
      {error && <span className="text-[12px] text-peligro">{error}</span>}
    </div>
  )
}
