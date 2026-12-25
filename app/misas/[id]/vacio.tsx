import type { ReactNode } from 'react'

/**
 * El estado vacío de una pestaña de la celebración (dirección C, 2026-12-25):
 * un ícono, qué falta, una línea de guía y —solo para quien puede— una acción
 * discreta en contorno, nunca en el acento (DESIGN.md · estados vacíos).
 */
export default function Vacio({
  icono,
  titulo,
  children,
  accion,
}: {
  icono: ReactNode
  titulo: string
  children: ReactNode
  accion?: ReactNode
}) {
  return (
    <div className="mt-3 flex flex-col items-center gap-1 rounded-2xl border border-dashed border-borde-fuerte px-4 py-7 text-center">
      <span aria-hidden className="mb-1.5 grid size-10 place-items-center rounded-xl bg-superficie-alta text-texto-tenue">
        {icono}
      </span>
      <p className="text-[0.9375rem] font-bold">{titulo}</p>
      <p className="max-w-[34ch] text-sm text-texto-tenue">{children}</p>
      {accion && <div className="mt-3">{accion}</div>}
    </div>
  )
}
