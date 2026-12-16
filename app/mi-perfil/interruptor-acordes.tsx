'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { guardarMostrarAcordes } from '@/app/repertorio/[cantoId]/acciones'

/**
 * «Acordes en la lectura» en Perfil (Escenario, 2026-12-16).
 *
 * Reemplaza a la vieja elección «Cantar / Cantar + instrumento»: la
 * preferencia es una sola, `mostrar_acordes` de `preferencias_perfil`, la
 * misma que usa el interruptor de la lectura. Se pinta al instante
 * (`useOptimistic`) y la action + RLS deciden si se guarda.
 */
export default function InterruptorAcordes({ mostrarAcordes }: { mostrarAcordes: boolean }) {
  const router = useRouter()
  const [, empezar] = useTransition()
  const [optimista, aplicarOptimista] = useOptimistic(mostrarAcordes)
  const [error, setError] = useState<string | null>(null)

  function alternar() {
    setError(null)
    empezar(async () => {
      aplicarOptimista(!optimista)
      const resultado = await guardarMostrarAcordes(!optimista)
      if (!resultado.ok) setError(resultado.error)
      router.refresh()
    })
  }

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={optimista}
        aria-label="Acordes en la lectura"
        onClick={alternar}
        className="tactil flex min-h-11 w-full items-center gap-3 py-3 text-left"
      >
        <span className="flex-1 text-[15px] font-semibold text-texto">
          Acordes en la lectura
        </span>
        <span
          aria-hidden
          className={`relative flex h-6 w-10 shrink-0 items-center rounded-full border px-0.5 transition-colors ${
            optimista
              ? 'border-texto bg-texto'
              : 'border-borde-fuerte bg-superficie'
          }`}
        >
          <span
            className={`size-4 rounded-full transition-transform ${
              optimista ? 'ml-auto bg-fondo' : 'bg-texto-tenue'
            }`}
          />
        </span>
      </button>
      {error && (
        <p role="alert" className="pb-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </>
  )
}
