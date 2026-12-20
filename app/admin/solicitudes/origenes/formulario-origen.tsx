'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { crearOrigen } from './acciones'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'

const campo =
  'tactil rounded-[14px] border border-borde-fuerte bg-superficie px-3.5 text-base text-texto placeholder:text-texto-tenue focus:border-acento disabled:opacity-40'

/** Alta de un origen: código (se guarda en mayúsculas) y nombre. */
export default function FormularioOrigen() {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const [codigo, setCodigo] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        setHecho(null)
        empezar(async () => {
          const r = await crearOrigen({ codigo, nombre })
          if (!r.ok) {
            setError(r.error)
            return
          }
          setHecho(`Origen ${codigo.trim().toUpperCase()} creado.`)
          setCodigo('')
          setNombre('')
          router.refresh()
        })
      }}
      className="mt-3 flex flex-col gap-2"
    >
      <label className="text-sm text-texto-tenue" htmlFor="origen-codigo">
        Código (por ejemplo SANJOSE)
      </label>
      <input
        id="origen-codigo"
        value={codigo}
        onChange={(e) => setCodigo(e.target.value)}
        disabled={ocupado}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        required
        className={`${campo} uppercase`}
      />
      <label className="mt-1 text-sm text-texto-tenue" htmlFor="origen-nombre">
        Nombre (por ejemplo Parroquia San José)
      </label>
      <input
        id="origen-nombre"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        disabled={ocupado}
        autoComplete="off"
        required
        className={campo}
      />
      <button type="submit" disabled={ocupado} className={clasesBotonIcono('lleno', 'mt-2 w-full text-sm')}>
        Crear origen
      </button>
      <div aria-live="polite">
        {error && (
          <p role="alert" className="text-sm text-peligro">
            {error}
          </p>
        )}
        {hecho && <p className="text-sm text-texto">{hecho}</p>}
      </div>
    </form>
  )
}
