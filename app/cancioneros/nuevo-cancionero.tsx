'use client'

import { useState, useTransition } from 'react'
import { crearCancionero } from './acciones'
import { TITULO_MAX } from '@/lib/motores/cancionero'
import { IconoAgregar } from '@/app/componentes/iconos'

const CAMPO =
  'h-11 w-full min-w-0 rounded-lg border border-borde-fuerte bg-superficie px-3 text-base text-texto transition-colors placeholder:text-texto-tenue hover:border-texto-tenue focus:border-acento disabled:opacity-60'

/**
 * «Nuevo cancionero»: solo el título. Al crearlo, la acción lleva a elegir los
 * cantos (`/cancioneros/<id>/editar`).
 */
export default function NuevoCancionero({ tituloInicial = '' }: { tituloInicial?: string }) {
  const [titulo, setTitulo] = useState(tituloInicial)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()

  function crear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    empezar(async () => {
      // Si sale bien, la acción redirige y esto no vuelve.
      const r = await crearCancionero({ titulo })
      if (r && !r.ok) setError(r.error)
    })
  }

  return (
    <form onSubmit={crear} className="mt-4">
      <label htmlFor="titulo-cancionero" className="block text-[12px] font-bold text-texto-tenue">
        Nuevo cancionero
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="titulo-cancionero"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          maxLength={TITULO_MAX}
          placeholder="Misa de mi abuelita"
          disabled={pendiente}
          className={CAMPO}
        />
        <button
          type="submit"
          disabled={pendiente || titulo.trim() === ''}
          className="tactil inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-acento px-3.5 text-sm font-bold text-sobre-acento transition-colors hover:brightness-110 disabled:opacity-50"
        >
          <IconoAgregar tamano={16} />
          Crear
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </form>
  )
}
