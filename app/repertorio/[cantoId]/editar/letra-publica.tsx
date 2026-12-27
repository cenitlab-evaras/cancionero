'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { marcarLetraPublica } from '../../acciones'

/**
 * «Letra pública» (cancioneros personales, 2026-12-25): solo con esta marca el
 * enlace público de un cancionero muestra la letra del canto, y nunca sus
 * acordes. Apagada por defecto: nada sale sin que el director lo decida.
 */
export default function LetraPublica({ cantoId, publica }: { cantoId: string; publica: boolean }) {
  const router = useRouter()
  const [optimista, aplicar] = useOptimistic(publica)
  const [error, setError] = useState<string | null>(null)
  const [, empezar] = useTransition()

  return (
    <section className="mt-8 border-t border-borde pt-5">
      <label className="tactil flex min-h-11 items-start gap-3">
        <input
          type="checkbox"
          checked={optimista}
          onChange={(e) => {
            const valor = e.target.checked
            setError(null)
            empezar(async () => {
              aplicar(valor)
              const r = await marcarLetraPublica({ cantoId, publica: valor })
              if (!r.ok) setError(r.error)
              router.refresh()
            })
          }}
          className="mt-1 size-5 shrink-0 accent-[var(--color-acento)]"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-texto">Letra pública</span>
          <span className="block text-[13px] text-texto-tenue">
            Se puede ver, sin acordes, en los enlaces compartidos de los cancioneros. Márcala solo si el coro puede
            publicar esta letra.
          </span>
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </section>
  )
}
