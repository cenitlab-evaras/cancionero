'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { guardarMostrarAcordes } from '@/app/repertorio/[cantoId]/acciones'
import TituloSeccion from '@/app/componentes/titulo-seccion'

/**
 * «Cantar» en Mi perfil (2026-12-02).
 *
 * La tarea elegida al entrar se cambia acá. Con instrumento se muestra cifrado
 * y tono; sin instrumento, la letra sola. Es la MISMA preferencia que el
 * interruptor «Acordes» de la lectura (una sola fuente), y el patrón es el de
 * TamanoLetra: optimista, con `router.refresh()` para volver al valor real si
 * el guardado falla.
 */
export default function TareaLectura({ mostrarAcordes }: { mostrarAcordes: boolean }) {
  const router = useRouter()
  const [, iniciarTransicion] = useTransition()
  const [optimista, aplicarOptimista] = useOptimistic(mostrarAcordes)
  const [error, setError] = useState<string | null>(null)

  function elegir(tocar: boolean) {
    if (tocar === optimista) return
    setError(null)
    iniciarTransicion(async () => {
      aplicarOptimista(tocar)
      const r = await guardarMostrarAcordes(tocar)
      if (!r.ok) setError(r.error)
      router.refresh()
    })
  }

  return (
    <section className="mt-10 border-t border-borde pt-6" aria-labelledby="titulo-tarea">
      <TituloSeccion id="titulo-tarea">Cantar</TituloSeccion>
      <p className="mt-1 max-w-prose text-sm text-texto-tenue">
        Con instrumento se muestra el cifrado y el tono; sin instrumento, la letra sola.
      </p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Cómo cantás los cantos">
        <button
          type="button"
          aria-pressed={!optimista}
          onClick={() => elegir(false)}
          className={`tactil inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors ${
            !optimista
              ? 'border-acento font-semibold text-acento'
              : 'border-borde text-texto-tenue hover:border-borde-fuerte hover:text-texto'
          }`}
        >
          Cantar
        </button>
        <button
          type="button"
          aria-pressed={optimista}
          onClick={() => elegir(true)}
          className={`tactil inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors ${
            optimista
              ? 'border-acento font-semibold text-acento'
              : 'border-borde text-texto-tenue hover:border-borde-fuerte hover:text-texto'
          }`}
        >
          Cantar + instrumento
        </button>
      </div>

      {error && (
        <p role="status" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </section>
  )
}
