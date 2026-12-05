'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { Nivel } from '@/lib/motores/nivel'
import { guardarNivel } from '@/app/mas/acciones'

/**
 * «Subir a Alta» (2026-12-05): la única acción del portón de nivel.
 *
 * Guarda la preferencia de la persona y refresca para que el servidor vuelva a
 * resolver la pantalla; el nivel es presentación y no toca sus permisos.
 */

const NOMBRES: Record<Nivel, string> = {
  facil: 'Fácil',
  media: 'Media',
  alta: 'Alta',
}

export default function BotonSubirNivel({ nivel }: { nivel: Nivel }) {
  const router = useRouter()
  const [pendiente, iniciarTransicion] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function subir() {
    setError(null)
    iniciarTransicion(async () => {
      const resultado = await guardarNivel({ nivel })
      if (!resultado.ok) setError(resultado.error)
      router.refresh()
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={subir}
        disabled={pendiente}
        className="tactil inline-flex min-h-11 items-center rounded-lg bg-acento px-4 text-sm font-semibold text-sobre-acento transition-opacity hover:brightness-110 active:brightness-95 disabled:opacity-40"
      >
        Subir a {NOMBRES[nivel]}
      </button>
      {error && (
        <p role="status" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </>
  )
}
