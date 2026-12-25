'use client'

import { useState, type ReactNode } from 'react'

/**
 * La parte de cliente de una carta con varias posiciones (2026-12-25).
 *
 * Los dibujos llegan TODOS pintados desde el servidor (`vistas`); acá solo se
 * elige cuál se ve. Tocar la carta entera —84 px de ancho, bien por encima de
 * los 44 px de un blanco táctil— pasa a la siguiente y, después de la última,
 * vuelve a la primera. «1/3» dice en cuál se está.
 *
 * Con una sola posición la carta no es un botón: no se ofrece un gesto que no
 * hace nada. Igual reserva la fila del contador, para que todas las cartas de
 * la tira midan lo mismo.
 */
export default function PosicionesCarta({
  nombre,
  vistas,
  cabeza,
}: {
  /** El nombre como se lee (puede venir en Do-Re-Mi): para la etiqueta accesible. */
  nombre: string
  vistas: ReactNode[]
  cabeza: ReactNode
}) {
  const [actual, setActual] = useState(0)
  const total = vistas.length
  const i = actual % total
  const marco =
    'flex w-[84px] shrink-0 flex-col items-center gap-1 rounded-lg border border-borde bg-superficie px-1 pt-2 pb-1'

  if (total < 2) {
    return (
      <div className={marco}>
        {cabeza}
        {vistas[0]}
        <span aria-hidden className="h-4" />
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={() => setActual((i + 1) % total)}
      aria-label={`${nombre}: posición ${i + 1} de ${total}. Toca para ver la siguiente.`}
      className={`${marco} tactil cursor-pointer hover:border-borde-fuerte focus-visible:outline-2 focus-visible:outline-texto`}
    >
      {cabeza}
      {vistas[i]}
      <span aria-hidden className="h-4 text-xs leading-4 tabular-nums text-texto-tenue">
        {i + 1}/{total}
      </span>
    </button>
  )
}
