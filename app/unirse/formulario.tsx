'use client'

import { useState, useTransition } from 'react'
import { unirseConQr, unirseConSesion } from './acciones'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'

const campo =
  'tactil min-h-12 w-full rounded-[14px] border border-borde-fuerte bg-superficie px-3.5 text-base placeholder:text-texto-tenue focus:border-acento disabled:opacity-60'

export default function FormularioUnirse({ token, conSesion }: { token: string; conSesion: boolean }) {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [tieneCuenta, setTieneCuenta] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()

  if (conSesion) {
    return (
      <div className="mt-8">
        <button
          type="button"
          disabled={pendiente}
          onClick={() => empezar(async () => setError((await unirseConSesion(token)).error))}
          className={clasesBotonIcono('lleno', 'min-h-12 w-full text-base')}
        >
          {pendiente ? 'Entrando…' : 'Unirme al coro'}
        </button>
        {error && <p role="alert" className="mt-3 text-sm text-peligro">{error}</p>}
      </div>
    )
  }

  return (
    <form
      method="post"
      className="mt-8 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        empezar(async () => setError((await unirseConQr(token, { email, clave, tieneCuenta })).error))
      }}
    >
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="tu@correo.cl"
        aria-label="Tu correo"
        autoComplete="email"
        required
        disabled={pendiente}
        className={campo}
      />
      <input
        type="password"
        value={clave}
        onChange={(e) => setClave(e.target.value)}
        placeholder={tieneCuenta ? 'Tu contraseña' : 'Una contraseña (8 o más)'}
        aria-label="Contraseña"
        autoComplete={tieneCuenta ? 'current-password' : 'new-password'}
        minLength={8}
        required
        disabled={pendiente}
        className={campo}
      />
      <label className="flex items-center gap-2 text-sm text-texto-tenue">
        <input type="checkbox" checked={tieneCuenta} onChange={(e) => setTieneCuenta(e.target.checked)} />
        Ya tengo cuenta en CantaCenit
      </label>
      <button
        type="submit"
        disabled={pendiente}
        className={clasesBotonIcono('lleno', 'mt-2 min-h-12 w-full text-base')}
      >
        {pendiente ? 'Entrando…' : tieneCuenta ? 'Entrar y unirme' : 'Crear cuenta y entrar'}
      </button>
      {error && <p role="alert" className="text-sm text-peligro">{error}</p>}
    </form>
  )
}
