'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { alternarOrigen } from './acciones'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'

/** Una fila de origen: activar o desactivar, descargar el QR y copiar el enlace. */
export default function FilaOrigen({
  id,
  codigo,
  nombre,
  activo,
  conversaciones,
  enlace,
}: {
  id: string
  codigo: string
  nombre: string
  activo: boolean
  conversaciones: number
  /** El enlace de WhatsApp armado en el servidor; `null` si falta el número del bot. */
  enlace: string | null
}) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  async function copiar() {
    if (!enlace) return
    try {
      await navigator.clipboard.writeText(enlace)
      setError(null)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      setError('No pudimos copiar el enlace.')
    }
  }

  return (
    <li className="border-b border-borde/70 py-3">
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{nombre}</span>
        <span className={`shrink-0 text-[12.5px] ${activo ? 'text-exito' : 'text-texto-tenue'}`}>
          {activo ? 'Activo' : 'Desactivado'}
        </span>
      </div>
      <p className="mt-0.5 text-sm text-texto-tenue">
        <span className="font-mono">{codigo}</span>
        {' · '}
        {conversaciones === 1 ? '1 conversación' : `${conversaciones} conversaciones`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {enlace ? (
          <>
            <a
              href={`/admin/solicitudes/origenes/qr/${encodeURIComponent(codigo)}`}
              download
              className={clasesBotonIcono('borde', 'px-3 text-sm')}
            >
              Descargar QR
            </a>
            <button type="button" onClick={copiar} className={clasesBotonIcono('borde', 'px-3 text-sm')}>
              Copiar enlace
            </button>
          </>
        ) : null}
        <button
          type="button"
          disabled={ocupado}
          onClick={() => {
            setError(null)
            empezar(async () => {
              const r = await alternarOrigen({ id, activo: !activo })
              if (!r.ok) {
                setError(r.error)
                return
              }
              router.refresh()
            })
          }}
          className={clasesBotonIcono('plano', 'px-3 text-sm')}
        >
          {activo ? 'Desactivar' : 'Activar'}
        </button>
      </div>
      <div aria-live="polite">
        {copiado && <p className="mt-2 text-sm text-texto">Enlace copiado</p>}
        {error && (
          <p role="alert" className="mt-2 text-sm text-peligro">
            {error}
          </p>
        )}
      </div>
    </li>
  )
}
