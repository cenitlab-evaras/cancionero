'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { IconoLista } from '@/app/componentes/iconos'
import { guardarMostrarLecturas } from '@/app/mas/acciones'

/**
 * «Lecturas del domingo» on/off (2026-11-25).
 *
 * Decide si «Mi misa» muestra las lecturas que el director ya guardó. No hay
 * estado intermedio de lectura: lo cargado es lo publicado, y esto es solo la
 * preferencia de quien mira.
 */
export default function InterruptorLecturas({ prendido }: { prendido: boolean }) {
  const [pendiente, startTransition] = useTransition()
  const [optimista, aplicarOptimista] = useOptimistic(prendido)
  const [error, setError] = useState<string | null>(null)

  function alternar() {
    setError(null)
    startTransition(async () => {
      aplicarOptimista(!optimista)
      const resultado = await guardarMostrarLecturas(!optimista)
      if (!resultado.ok) setError(resultado.error)
    })
  }

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={optimista}
        onClick={alternar}
        disabled={pendiente}
        className="tactil flex min-h-14 w-full items-center gap-4 rounded-lg px-2 py-2 text-left transition-colors hover:bg-superficie disabled:opacity-40"
      >
        <span className="text-texto-tenue">
          <IconoLista />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate">Lecturas del domingo</span>
          <span className="block text-sm text-texto-tenue">
            Muéstralas en Mi celebración
          </span>
        </span>
        <span
          aria-hidden
          className={`relative h-6 w-10 shrink-0 rounded-full border transition-colors ${
            optimista ? 'border-acento bg-acento/30' : 'border-borde bg-superficie-alta'
          }`}
        >
          <span
            className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-transform ${
              optimista ? 'translate-x-5 bg-acento' : 'translate-x-1 bg-texto-tenue'
            }`}
          />
        </span>
      </button>
      {error && (
        <p role="alert" className="px-2 pb-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </>
  )
}
