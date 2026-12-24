'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { descartarSugerenciaCelebracion, marcarCelebracion } from './acciones'

type Pendiente = { cantoId: string; titulo: string; celebracion: string; nombre: string; cuantos: number; quienes: string[] }

/** «Para celebraciones» en Sugerencias (director, 2026-12-24): aprobar o descartar. */
export default function PendientesCelebracion({ pendientes }: { pendientes: Pendiente[] }) {
  if (pendientes.length === 0) return null
  return (
    <section className="mt-8">
      <h2 className="text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">Para celebraciones</h2>
      <ul className="mt-2 divide-y divide-borde border-t border-borde">
        {pendientes.map((p) => (
          <Fila key={`${p.cantoId}·${p.celebracion}`} p={p} />
        ))}
      </ul>
    </section>
  )
}

function Fila({ p }: { p: Pendiente }) {
  const [hecho, setHecho] = useState<null | 'aprobado' | 'descartado'>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()
  const entrada = { cantoId: p.cantoId, celebracion: p.celebracion }

  const correr = (accion: 'aprobado' | 'descartado') =>
    empezar(async () => {
      const r = accion === 'aprobado' ? await marcarCelebracion(entrada, true) : await descartarSugerenciaCelebracion(entrada)
      if (r.ok) setHecho(accion)
      else setError(r.error)
    })

  return (
    <li className="flex items-center gap-3 py-2.5">
      <Link href={`/repertorio/${p.cantoId}`} className="tactil min-w-0 flex-1">
        <span className="block truncate text-base text-texto">{p.titulo}</span>
        <span className="block text-sm text-texto-tenue">
          Para {p.nombre.toLowerCase()} · {p.cuantos === 1 ? '1 persona' : `${p.cuantos} personas`}
          {p.quienes.length > 0 ? ` (${p.quienes.join(', ')})` : ''}
        </span>
        {error && <span className="block text-[12px] text-peligro">{error}</span>}
      </Link>
      {hecho ? (
        <span className={`shrink-0 text-sm font-bold ${hecho === 'aprobado' ? 'text-exito' : 'text-texto-tenue'}`}>
          {hecho === 'aprobado' ? 'Aprobado ✓' : 'Descartado'}
        </span>
      ) : (
        <span className="flex shrink-0 gap-1.5">
          <button
            type="button"
            disabled={pendiente}
            onClick={() => correr('aprobado')}
            className="tactil min-h-10 rounded-full bg-acento px-3 text-[13px] font-bold text-sobre-acento disabled:opacity-50"
          >
            Aprobar
          </button>
          <button
            type="button"
            disabled={pendiente}
            onClick={() => correr('descartado')}
            className="tactil min-h-10 rounded-full border border-borde-fuerte px-3 text-[13px] font-bold text-texto-tenue disabled:opacity-50"
          >
            Descartar
          </button>
        </span>
      )}
    </li>
  )
}
