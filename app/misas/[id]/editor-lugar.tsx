'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'
import { IconoCerrar } from '@/app/componentes/iconos'
import { guardarContextoDeMisa } from '../acciones'

const CAMPO =
  'h-11 w-full rounded-lg border border-borde-fuerte bg-superficie px-3 text-base text-texto transition-colors placeholder:text-texto-tenue hover:border-texto-tenue focus:border-acento'

/**
 * El lugar de la celebración, en un `<dialog>` chico (H31; desde el
 * 2026-12-25 se abre con «Cambiar» en Detalles o desde «⋯»).
 *
 * `null` en el campo no existe para el zod de la acción: para vaciar se manda
 * la cadena vacía, que la acción guarda como «sin indicar».
 */
export default function EditorLugar({
  misaId,
  lugar,
  abierto,
  onCerrar,
}: {
  misaId: string
  lugar: string | null
  abierto: boolean
  onCerrar: () => void
}) {
  const router = useRouter()
  const ref = useRef<HTMLDialogElement>(null)
  const [valor, setValor] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (abierto && !dialog.open) {
      setValor(lugar ?? '')
      setError(null)
      dialog.showModal()
      dialog.querySelector<HTMLInputElement>('input')?.focus()
    } else if (!abierto && dialog.open) {
      dialog.close()
    }
  }, [abierto, lugar])

  function cerrar() {
    if (guardando) return
    onCerrar()
  }

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    try {
      const r = await guardarContextoDeMisa({ misaId, lugar: valor.trim() })
      if (!r.ok) {
        setError(r.error)
        return
      }
      onCerrar()
      router.refresh()
    } catch {
      // Una red caída o una sesión vencida rechazan la promesa: se dice acá y
      // el diálogo queda abierto para reintentar.
      setError('No pudimos guardar. Intenta de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="editor-lugar-titulo"
      onCancel={(e) => {
        e.preventDefault()
        cerrar()
      }}
      onClick={(e) => {
        if (e.target === ref.current) cerrar()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-borde-fuerte bg-superficie p-4 text-texto backdrop:bg-velo"
    >
      <div className="flex items-center gap-2">
        <h2 id="editor-lugar-titulo" className="min-w-0 flex-1 text-base font-semibold">
          Lugar
        </h2>
        <button
          type="button"
          onClick={cerrar}
          disabled={guardando}
          aria-label="Cerrar"
          className={clasesBotonIcono('plano', 'disabled:opacity-40')}
        >
          <IconoCerrar tamano={20} />
        </button>
      </div>

      <form onSubmit={guardar} className="mt-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-texto-tenue">Dónde es la celebración</span>
          <input
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            maxLength={200}
            placeholder="Capilla del colegio"
            className={CAMPO}
          />
        </label>

        {error && (
          <p role="alert" className="mt-3 text-sm text-peligro">
            {error}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={cerrar}
            disabled={guardando}
            className={clasesBotonIcono('plano', 'px-4 disabled:opacity-40')}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className={clasesBotonIcono('lleno', 'px-4 disabled:opacity-40')}
          >
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
