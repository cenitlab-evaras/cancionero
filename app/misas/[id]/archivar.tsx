'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { archivarMisa } from '../acciones'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'

/**
 * Archivar una celebración que ya pasó (2026-11-23).
 *
 * Desde la dirección B (2026-12-25) se pide desde «⋯ › Archivar celebración»,
 * que solo se habilita cuando ya pasó —que es exactamente lo que la acción
 * acepta—. La confirmación sigue siendo explícita: un `<dialog>` de alerta con
 * «Archivar» en el color de peligro sin relleno, que avisa sin prometer un
 * borrado que no ocurre (la fila queda en la base como respaldo).
 */
export default function ArchivarMisa({
  misaId,
  abierto,
  onCerrar,
}: {
  misaId: string
  abierto: boolean
  onCerrar: () => void
}) {
  const router = useRouter()
  const ref = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (abierto && !dialog.open) {
      setError(null)
      dialog.showModal()
      // El foco va a «Cancelar»: en una alerta destructiva, la salida segura.
      dialog.querySelector<HTMLButtonElement>('[data-cancelar]')?.focus()
    } else if (!abierto && dialog.open) {
      dialog.close()
    }
  }, [abierto])

  function cerrar() {
    if (pendiente) return
    onCerrar()
  }

  function archivar() {
    setError(null)
    empezar(async () => {
      const r = await archivarMisa(misaId)
      if (!r.ok) {
        setError(r.error)
        return
      }
      router.push('/misas')
      router.refresh()
    })
  }

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby="archivar-titulo"
      aria-describedby="archivar-texto"
      onCancel={(e) => {
        e.preventDefault()
        cerrar()
      }}
      onClick={(e) => {
        if (e.target === ref.current) cerrar()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-borde-fuerte bg-superficie p-4 text-texto backdrop:bg-velo"
    >
      <h2 id="archivar-titulo" className="text-base font-semibold">
        ¿Archivar esta celebración?
      </h2>
      <p id="archivar-texto" className="mt-1 max-w-prose text-sm text-texto-tenue">
        Sale del calendario y del Inicio. La celebración y sus cantos no se borran: quedan
        guardados como respaldo.
      </p>

      {error && (
        <p role="alert" className="mt-3 text-sm text-peligro">
          {error}
        </p>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          data-cancelar
          onClick={cerrar}
          disabled={pendiente}
          className={clasesBotonIcono('plano', 'px-4')}
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={archivar}
          disabled={pendiente}
          className={clasesBotonIcono('borde', 'px-4 font-semibold !border-peligro !text-peligro')}
        >
          {pendiente ? 'Archivando…' : 'Archivar'}
        </button>
      </div>
    </dialog>
  )
}
