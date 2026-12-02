'use client'

import { useRouter } from 'next/navigation'
import { useOptimistic, useState, useTransition } from 'react'
import { IconoAgregar, IconoQuitar } from '@/app/componentes/iconos'
import { anclarFavorito } from './acciones'

/**
 * Guardar / Quitar (2026-11-25; copy 2026-12-02).
 *
 * El cambio se pinta al instante con `useOptimistic`; si la base lo rechaza
 * —un canto que ya no es visible, por ejemplo— vuelve atrás y dice por qué.
 * El `router.refresh()` reconcilia la lista con lo que la RLS dejó guardar.
 */
export default function BotonFavorito({
  cantoId,
  anclado,
}: {
  cantoId: string
  anclado: boolean
}) {
  const router = useRouter()
  const [optimista, aplicarOptimista] = useOptimistic(anclado)
  const [error, setError] = useState<string | null>(null)
  const [, empezar] = useTransition()

  function alternar() {
    setError(null)
    empezar(async () => {
      aplicarOptimista(!optimista)
      const resultado = await anclarFavorito(cantoId, !optimista)
      if (!resultado.ok) {
        setError(resultado.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        onClick={alternar}
        aria-pressed={optimista}
        aria-label={optimista ? 'Quitar de tus favoritas' : 'Guardar en tus favoritas'}
        className={`tactil inline-flex min-h-11 items-center gap-1 rounded-full border px-3 text-sm transition-colors ${
          optimista
            ? 'border-acento text-acento'
            : 'border-borde text-texto-tenue hover:border-borde-fuerte hover:text-texto'
        }`}
      >
        {optimista ? <IconoQuitar tamano={16} /> : <IconoAgregar tamano={16} />}
        {optimista ? 'Quitar' : 'Guardar'}
      </button>
      {error && (
        <p role="alert" className="max-w-[11rem] text-right text-sm text-peligro">
          {error}
        </p>
      )}
    </div>
  )
}
