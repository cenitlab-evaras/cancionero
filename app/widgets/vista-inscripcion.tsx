'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { guardarMiInscripcion, retirarMiInscripcion } from '@/app/misas/acciones'

/**
 * Anotarse a las próximas misas desde Hoy (el dueño, 2026-12-24). Usa las
 * mismas actions que la misa: «Me anoto» es el «Voy» de Mi misa; para decir si canta o toca un
 * instrumento se entra a la misa.
 */
export default function VistaInscripcion({
  misas,
}: {
  misas: { id: string; nombre: string; fecha: string; anotado: boolean }[]
}) {
  if (misas.length === 0) return <p className="mt-2 text-[14px] text-texto-tenue">No hay celebraciones por delante.</p>
  return (
    <ul className="mt-1">
      {misas.map((m) => (
        <Fila key={m.id} misa={m} />
      ))}
    </ul>
  )
}

function Fila({ misa }: { misa: { id: string; nombre: string; fecha: string; anotado: boolean } }) {
  const [anotado, setAnotado] = useState(misa.anotado)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()

  const alternar = () =>
    empezar(async () => {
      setError(null)
      const r = anotado
        ? await retirarMiInscripcion(misa.id)
        : await guardarMiInscripcion(misa.id, { aporte: 'asistencia', instrumento: null })
      if (r.ok) setAnotado(!anotado)
      else setError(r.error ?? 'No se pudo.')
    })

  return (
    <li className="flex items-center gap-3 border-b border-borde py-2 last:border-b-0">
      <Link href={`/misas/${misa.id}`} className="tactil min-w-0 flex-1">
        <span className="block truncate text-[15px] text-texto">{misa.nombre}</span>
        <span className="block text-[12px] text-texto-tenue">{misa.fecha}</span>
        {error && <span className="block text-[12px] text-peligro">{error}</span>}
      </Link>
      <button
        type="button"
        onClick={alternar}
        disabled={pendiente}
        aria-pressed={anotado}
        className={`tactil min-h-10 shrink-0 rounded-full px-3.5 text-[13px] font-bold disabled:opacity-50 ${
          anotado ? 'bg-exito/15 text-exito' : 'bg-acento text-sobre-acento'
        }`}
      >
        {pendiente ? '…' : anotado ? 'Anotado ✓' : 'Me anoto'}
      </button>
    </li>
  )
}
