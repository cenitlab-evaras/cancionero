'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { INSTRUMENTOS_DEL_CORO, nombreInstrumento, type Aporte } from '@/lib/motores/inscripcion'
import { IconoListo, IconoMicrofono, IconoNota } from '@/app/componentes/iconos'
import { guardarMiInscripcion, retirarMiInscripcion } from '../acciones'

type Mia = { aporte: Aporte; instrumento: string | null } | null

/**
 * «¿Vas a esta celebración?» — la declaración de una persona (H15), arriba de
 * la pestaña Quién va (dirección C, 2026-12-25).
 *
 * Un control segmentado: tocar «A cantar» o «A tocar» ya te anota; con «A
 * tocar» aparecen los instrumentos, que también guardan al tocarlos. Se pinta
 * al instante (`useOptimistic`) y, si la base lo rechaza, vuelve atrás con el
 * mensaje. Retirarse («No voy») no es destructivo: va en texto.
 *
 * Lo elegido va en marfil, no en el acento: en esta pantalla el único primario
 * es «Empezar».
 */
export default function Voy({ misaId, mia }: { misaId: string; mia: Mia }) {
  const router = useRouter()
  const [actual, ponerActual] = useOptimistic<Mia, Mia>(mia, (_, nueva) => nueva)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()

  function guardar(nueva: Mia) {
    setError(null)
    empezar(async () => {
      ponerActual(nueva)
      const r = nueva ? await guardarMiInscripcion(misaId, nueva) : await retirarMiInscripcion(misaId)
      if (!r.ok) {
        setError(r.error ?? 'No pudimos guardar.')
        return
      }
      router.refresh()
    })
  }

  const opciones: { aporte: Aporte; texto: string; icono: React.ReactNode }[] = [
    { aporte: 'vocal', texto: 'A cantar', icono: <IconoMicrofono tamano={16} /> },
    { aporte: 'instrumental', texto: 'A tocar', icono: <IconoNota tamano={16} /> },
  ]

  return (
    <div className="mt-3 max-w-md rounded-2xl border border-borde bg-superficie p-3.5" aria-busy={pendiente}>
      <h3 className="text-sm font-bold">{actual ? 'Vas a esta celebración' : '¿Vas a esta celebración?'}</h3>
      <div
        role="group"
        aria-label="Cómo vas"
        className="mt-2.5 grid grid-cols-2 gap-1 rounded-full border border-borde bg-fondo p-1"
      >
        {opciones.map((o) => {
          const elegida = actual?.aporte === o.aporte
          return (
            <button
              key={o.aporte}
              type="button"
              aria-pressed={elegida}
              onClick={() => {
                if (elegida) return
                guardar({
                  aporte: o.aporte,
                  instrumento: o.aporte === 'instrumental' ? (actual?.instrumento ?? 'guitarra') : null,
                })
              }}
              className={cn(
                'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-3 text-sm transition-colors',
                elegida ? 'bg-texto font-bold text-fondo' : 'text-texto hover:bg-superficie-alta'
              )}
            >
              {elegida ? <IconoListo tamano={16} /> : o.icono}
              {o.texto}
            </button>
          )
        })}
      </div>

      {actual?.aporte === 'instrumental' && (
        <div role="group" aria-label="Qué instrumento vas a tocar" className="mt-2.5 flex flex-wrap gap-2">
          {INSTRUMENTOS_DEL_CORO.map((i) => {
            const elegido = actual.instrumento === i
            return (
              <button
                key={i}
                type="button"
                aria-pressed={elegido}
                onClick={() => !elegido && guardar({ aporte: 'instrumental', instrumento: i })}
                className={cn(
                  'inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm transition-colors',
                  elegido
                    ? 'border-texto bg-superficie-alta font-bold text-texto'
                    : 'border-borde text-texto-tenue hover:border-borde-fuerte hover:text-texto'
                )}
              >
                {nombreInstrumento(i)}
              </button>
            )
          })}
        </div>
      )}

      {actual && (
        <div className="mt-1 flex min-h-11 items-center gap-1 text-sm text-texto-tenue">
          <span>
            {actual.aporte === 'vocal'
              ? 'Te anotaste a cantar.'
              : actual.aporte === 'asistencia'
                ? 'Vas sin especificar.'
                : `Te anotaste con ${nombreInstrumento(actual.instrumento).toLowerCase()}.`}
          </span>
          <button
            type="button"
            onClick={() => guardar(null)}
            className="-my-2 inline-flex min-h-11 items-center rounded-lg px-2 text-texto underline underline-offset-[3px] hover:text-acento"
          >
            No voy
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </div>
  )
}
