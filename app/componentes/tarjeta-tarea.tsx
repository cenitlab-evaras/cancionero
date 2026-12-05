'use client'

import { useState, useTransition } from 'react'
import { guardarNivel, guardarTarea } from '@/app/mas/acciones'
import type { NivelGuardado } from '@/lib/motores/nivel'

/**
 * «¿Qué vas a hacer?» — la primera vez en el nivel Fácil (2026-12-02).
 *
 * La versión anterior preguntaba «¿Querés ver todo?» y el miembro que toca
 * quedaba con letra sin acordes. Ahora la pregunta es la tarea: Cantar o
 * Cantar + instrumento. La tarea ES la preferencia de acordes (no se guarda
 * aparte), y la superficie sigue en Fácil en ambos casos. Quien ya eligió no
 * vuelve a verla; el cambio vive en Mi perfil.
 */
export default function TarjetaTarea({ guardado }: { guardado: NivelGuardado }) {
  const [pendiente, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  // Ya eligió alguna vez: no hay nada que preguntar.
  if (guardado !== null) return null

  function elegir(tarea: 'leer' | 'tocar') {
    setError(null)
    startTransition(async () => {
      const resultado = await guardarTarea({ tarea })
      if (!resultado.ok) setError(resultado.error)
    })
  }

  function verTodo() {
    setError(null)
    startTransition(async () => {
      const resultado = await guardarNivel({ nivel: 'alta' })
      if (!resultado.ok) setError(resultado.error)
    })
  }

  return (
    <section className="mt-10 rounded-[10px] border border-borde bg-superficie p-4">
      <p className="text-base font-semibold">¿Cómo vas a cantar?</p>
      <p className="mt-1 max-w-prose text-sm text-texto-tenue">
        Elegí una vez: cambia lo que ves mientras cantás. Lo podés cambiar en Mi perfil.
      </p>

      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => elegir('leer')}
          disabled={pendiente}
          className="tactil flex min-h-14 w-full flex-col items-start justify-center rounded-lg border border-borde-fuerte px-3 py-2 text-left transition-colors hover:border-texto-tenue disabled:opacity-40"
        >
          <span className="text-base font-semibold">Cantar</span>
          <span className="text-sm text-texto-tenue">Letra grande, sin acordes.</span>
        </button>
        <button
          type="button"
          onClick={() => elegir('tocar')}
          disabled={pendiente}
          className="tactil flex min-h-14 w-full flex-col items-start justify-center rounded-lg border border-borde-fuerte px-3 py-2 text-left transition-colors hover:border-texto-tenue disabled:opacity-40"
        >
          <span className="text-base font-semibold">Cantar + instrumento</span>
          <span className="text-sm text-texto-tenue">Cifrado y tono a mano.</span>
        </button>
      </div>

      <button
        type="button"
        onClick={verTodo}
        disabled={pendiente}
        className="tactil mt-3 inline-flex min-h-11 items-center text-sm text-texto-tenue underline underline-offset-2 hover:text-texto disabled:opacity-40"
      >
        Ver la app completa
      </button>

      {error && (
        <p role="alert" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </section>
  )
}
