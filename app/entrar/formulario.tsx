'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'
import { IconoOjo, IconoOjoCerrado } from '@/app/componentes/iconos'

/**
 * Único Client Component de la entrada: Auth necesita correr en el navegador
 * para que la sesión quede en las cookies.
 *
 * El ojo de la contraseña (2026-12-16) muestra u oculta lo escrito: es un
 * botón de 44 px dentro del campo, con `aria-label` que dice qué hace y
 * `aria-pressed` con el estado. Sirve para verificar lo que se tecleó o pegó
 * antes de mandar el formulario, sin depender del autocompletado.
 */
export default function FormularioEntrar() {
  const router = useRouter()
  const [verPassword, setVerPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const idPassword = useId()

  async function entrar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setCargando(true)
    setError(null)

    // Se leen del formulario y no de estados de React: el autocompletado y el
    // gestor de contraseñas de Chrome rellenan los campos sin disparar siempre
    // `onChange`, y el envío mandaba valores viejos o vacíos («No pudimos
    // entrar…» con la contraseña correcta a la vista).
    const datos = new FormData(e.currentTarget)
    const email = String(datos.get('email') ?? '').trim()
    const password = String(datos.get('password') ?? '')

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError('No pudimos entrar con ese correo y contraseña.')
      setCargando(false)
      return
    }

    // La raíz decide a dónde va cada uno, con rutaInicial().
    router.replace('/')
    router.refresh()
  }

  const campo =
    'tactil rounded-lg border border-borde-fuerte bg-superficie px-3 text-base text-texto transition-colors placeholder:text-texto-tenue hover:border-texto-tenue focus:border-acento'

  return (
    <form method="post" onSubmit={entrar} className="mt-8 flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-texto-tenue">Correo</span>
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          autoCapitalize="none"
          defaultValue=""
          className={campo}
        />
      </label>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={idPassword} className="text-sm text-texto-tenue">
          Contraseña
        </label>
        <div className="relative">
          <input
            id={idPassword}
            name="password"
            type={verPassword ? 'text' : 'password'}
            required
            autoComplete="current-password"
            defaultValue=""
            className={`${campo} w-full pr-12`}
          />
          <button
            type="button"
            onClick={() => setVerPassword((v) => !v)}
            aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-pressed={verPassword}
            aria-controls={idPassword}
            title={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            className="tactil absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-texto-tenue transition-colors hover:text-texto"
          >
            {verPassword ? <IconoOjoCerrado tamano={20} /> : <IconoOjo tamano={20} />}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-peligro">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={cargando}
        className={clasesBotonIcono('lleno', 'mt-2 px-4 text-base')}
      >
        {cargando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  )
}
