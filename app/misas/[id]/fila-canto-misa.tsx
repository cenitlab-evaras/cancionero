'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import Deslizable from '@/app/componentes/deslizable'
import { quitarCanto } from '../acciones'

/**
 * Una fila de la lista de cantos de la misa. Para el director se desliza a la
 * izquierda y descubre «Quitar» (el dueño, 2026-10-17), sin entrar a «Armar la
 * misa». El canto sale de esta misa; sigue en el repertorio.
 */
export default function FilaCantoMisa({
  misaId,
  filaId,
  titulo,
  momento,
  tono,
  enEnsayo = false,
  puedeQuitar,
}: {
  misaId: string
  filaId: string
  titulo: string
  /** Sin momento cuando la lista ya va agrupada bajo su subtítulo (2026-12-25). */
  momento?: string
  tono: string | null
  /** El canto todavía está en ensayo: es parte de por qué la complejidad sube. */
  enEnsayo?: boolean
  puedeQuitar: boolean
}) {
  const router = useRouter()
  const [quitada, setQuitada] = useState(false)
  if (quitada) return null

  const fila = (
    <Link
      href={`/misas/${misaId}/${filaId}`}
      className="-mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-superficie"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base">{titulo}</span>
        {(momento || enEnsayo) && (
          <span className="mt-0.5 flex items-center gap-1.5 text-sm text-texto-tenue">
            {momento}
            {momento && enEnsayo && <span aria-hidden>·</span>}
            {enEnsayo && (
              <span className="inline-flex h-[22px] items-center rounded-full border border-borde-fuerte px-2 text-xs text-texto-tenue">
                En ensayo
              </span>
            )}
          </span>
        )}
      </span>
      {/* H27 · el tono en que va EN ESTA MISA, si el director lo fijó; si
          no, el original del cifrado. Va en ámbar: es un acorde. */}
      {tono && <span className="shrink-0 font-cifrado text-sm text-acorde">{tono}</span>}
    </Link>
  )

  return (
    <li>
      {puedeQuitar ? (
        // El `px-2` de adentro deja ver el fondo del hover de la fila (que
        // sale 8 px por lado) dentro del recorte del deslizable; el `-mx-2`
        // de afuera lo compensa para que el título quede alineado con el
        // subtítulo del momento, como en la fila del miembro.
        <div className="-mx-2">
        <Deslizable
          texto="Quitar"
          alConfirmar={() => quitarCanto({ misaId, filaId })}
          alTerminar={() => {
            setQuitada(true)
            router.refresh()
          }}
          className="px-2"
        >
          {fila}
        </Deslizable>
        </div>
      ) : (
        fila
      )}
    </li>
  )
}
