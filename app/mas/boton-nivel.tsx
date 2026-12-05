'use client'

import { useState, useTransition } from 'react'
import { IconoCambiar } from '@/app/componentes/iconos'
import type { Nivel } from '@/lib/motores/nivel'
import { guardarNivel } from './acciones'

/**
 * El interruptor de nivel de «Más» (2026-12-03).
 *
 * Es un botón, no un enlace: no hay una ruta propia del cambio, lo que cambia
 * es cómo se presenta la app entera. La elección se guarda por persona y la
 * acción revalida el layout para que la barra y la portada se rehagan.
 */
export default function BotonNivel({
  nivel,
  texto,
}: {
  nivel: Nivel
  texto: string
}) {
  const [pendiente, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function cambiar() {
    setError(null)
    startTransition(async () => {
      const resultado = await guardarNivel({ nivel })
      if (!resultado.ok) setError(resultado.error)
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={cambiar}
        disabled={pendiente}
        className="tactil flex min-h-14 w-full items-center gap-4 rounded-lg px-2 py-2 text-left transition-colors hover:bg-superficie disabled:opacity-40"
      >
        <span className="text-texto-tenue">
          <IconoCambiar />
        </span>
        <span className="min-w-0 flex-1 truncate">
          {pendiente ? 'Cambiando…' : texto}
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
