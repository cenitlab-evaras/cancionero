'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { agregarAlCancionero, crearCancionero } from './acciones'
import { TITULO_MAX } from '@/lib/motores/cancionero'
import { Hoja } from '@/app/componentes/hoja-tamano'
import { IconoAgregar, IconoLista, IconoListo } from '@/app/componentes/iconos'

/**
 * «Agregar a un cancionero», junto al corazón de la lectura de un canto: una
 * hoja con mis cancioneros del coro y «Nuevo cancionero».
 */
export default function AgregarACancionero({
  cantoId,
  tituloCanto,
  cancioneros,
}: {
  cantoId: string
  tituloCanto: string
  cancioneros: { id: string; titulo: string; yaEsta: boolean }[]
}) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [pendiente, empezar] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [titulo, setTitulo] = useState('')

  function agregar(id: string, nombre: string) {
    setError(null)
    setAviso(null)
    empezar(async () => {
      const r = await agregarAlCancionero({ id, cantoId })
      if (!r.ok) setError(r.error)
      else setAviso(`Agregado a «${nombre}».`)
      router.refresh()
    })
  }

  function crear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    empezar(async () => {
      const r = await crearCancionero({ titulo, cantoId })
      if (r && !r.ok) setError(r.error)
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label="Agregar a un cancionero"
        title="Agregar a un cancionero"
        aria-expanded={abierto}
        className="tactil flex size-11 shrink-0 items-center justify-center rounded-lg text-texto-tenue hover:text-texto"
      >
        <IconoLista />
      </button>

      <Hoja abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Agregar a un cancionero">
        <p className="truncate text-sm text-texto-tenue">{tituloCanto}</p>
        {cancioneros.length > 0 && (
          <ul className="mt-2">
            {cancioneros.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={pendiente || c.yaEsta}
                  onClick={() => agregar(c.id, c.titulo)}
                  className="tactil -mx-2 flex min-h-[54px] w-[calc(100%+1rem)] items-center gap-3 rounded-lg border-b border-borde px-2 py-2 text-left hover:bg-superficie-alta disabled:opacity-60"
                >
                  <span className="min-w-0 flex-1 truncate">{c.titulo}</span>
                  {c.yaEsta ? (
                    <span className="flex shrink-0 items-center gap-1 text-sm text-texto-tenue">
                      <IconoListo tamano={16} /> ya está
                    </span>
                  ) : (
                    <IconoAgregar tamano={18} className="shrink-0 text-acento" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={crear} className="mt-4">
          <label htmlFor="nuevo-cancionero-hoja" className="block text-[12px] font-bold text-texto-tenue">
            Nuevo cancionero
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="nuevo-cancionero-hoja"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={TITULO_MAX}
              placeholder="Misa de mi abuelita"
              disabled={pendiente}
              className="h-11 w-full min-w-0 rounded-lg border border-borde-fuerte bg-fondo px-3 text-base text-texto placeholder:text-texto-tenue focus:border-acento"
            />
            <button
              type="submit"
              disabled={pendiente || titulo.trim() === ''}
              className="tactil inline-flex min-h-11 shrink-0 items-center rounded-xl bg-acento px-3.5 text-sm font-bold text-sobre-acento disabled:opacity-50"
            >
              Crear
            </button>
          </div>
        </form>

        <p role="status" className="mt-3 min-h-5 text-sm">
          {error ? <span className="text-peligro">{error}</span> : aviso ? <span className="text-texto-tenue">{aviso}</span> : null}
        </p>
      </Hoja>
    </>
  )
}
