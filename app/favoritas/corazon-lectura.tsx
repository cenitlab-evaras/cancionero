'use client'

import { useRouter } from 'next/navigation'
import { useOptimistic, useState, useTransition } from 'react'
import { IconoFavorito } from '@/app/componentes/iconos'
import { anclarFavorito } from './acciones'

/**
 * El ♡ de la lectura (2026-12-25, pedido del dueño): marcar una favorita
 * mientras se canta, que es cuando uno decide que le gusta. Misma acción que
 * «Guardar» de Buscar y Favoritas; alimenta la lista y el widget de favoritas.
 *
 * Marfil y no ámbar: en la lectura lo único cálido es el acorde (DESIGN.md).
 */
export default function CorazonLectura({ cantoId, anclado }: { cantoId: string; anclado: boolean }) {
  const router = useRouter()
  const [optimista, aplicarOptimista] = useOptimistic(anclado)
  const [error, setError] = useState<string | null>(null)
  const [, empezar] = useTransition()

  function alternar() {
    setError(null)
    empezar(async () => {
      aplicarOptimista(!optimista)
      const r = await anclarFavorito(cantoId, !optimista)
      if (!r.ok) {
        setError(r.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={alternar}
        aria-pressed={optimista}
        aria-label={optimista ? 'Quitar de tus favoritas' : 'Guardar en tus favoritas'}
        title={error ?? undefined}
        className={`tactil flex size-11 shrink-0 items-center justify-center rounded-lg ${
          optimista ? 'text-texto [&_path]:fill-current' : 'text-texto-tenue'
        } ${error ? 'text-peligro' : ''}`}
      >
        <IconoFavorito />
      </button>
      {error && (
        <span role="alert" className="sr-only">
          {error}
        </span>
      )}
    </>
  )
}
