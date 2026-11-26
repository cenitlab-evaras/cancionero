'use client'

import { useState, useTransition } from 'react'
import { guardarModo } from '@/app/mas/acciones'
import type { ModoGuardado } from '@/lib/motores/modo'

/**
 * «¿Querés ver todo?» — la primera vez en el modo simple (2026-11-25).
 *
 * Quien nunca eligió y es miembro entra en simple. Esta tarjeta chica no
 * bloquea nada y no vuelve a aparecer apenas la persona responde: «Así está
 * bien» guarda simple, «Ver todo» guarda normal. La salida también está en Más,
 * pero acá se ofrece en el momento en que la pregunta tiene sentido.
 */
export default function TarjetaModo({ guardado }: { guardado: ModoGuardado }) {
  const [pendiente, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  // Ya eligió alguna vez: no hay nada que preguntar.
  if (guardado !== null) return null

  function elegir(modo: 'simple' | 'normal') {
    setError(null)
    startTransition(async () => {
      const resultado = await guardarModo({ modo })
      if (!resultado.ok) setError(resultado.error)
    })
  }

  return (
    <section className="mt-10 rounded-[10px] border border-borde bg-superficie p-4">
      <p className="text-base font-semibold">¿Querés ver todo?</p>
      <p className="mt-1 max-w-prose text-sm text-texto-tenue">
        La app completa —repertorio, herramientas e historial— está a un toque, cuando quieras.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => elegir('simple')}
          disabled={pendiente}
          className="tactil inline-flex items-center justify-center rounded-full border border-borde px-4 text-sm text-texto hover:border-borde-fuerte disabled:opacity-40"
        >
          Así está bien
        </button>
        <button
          type="button"
          onClick={() => elegir('normal')}
          disabled={pendiente}
          className="tactil inline-flex items-center justify-center rounded-full bg-acento px-4 text-sm font-semibold text-sobre-acento disabled:opacity-40"
        >
          Ver todo
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </section>
  )
}
