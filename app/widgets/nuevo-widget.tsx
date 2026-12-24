'use client'

import { useState, useTransition } from 'react'
import { armarWidget, guardarWidget } from './acciones'
import { chipsDeReceta, type Receta } from '@/lib/motores/widget-receta'
import type { Pintado } from '@/lib/motores/widget-datos'
import { IconoAgregar } from '@/app/componentes/iconos'
import VistaLecturas from './vista-lecturas'

const IDEAS = ['las lecturas de hoy', 'las 5 más cantadas en la comunión', 'próximas misas', 'cantos que hace tiempo no cantamos']

/** «+ Widget»: pedir en palabras → vista previa → guardar (2026-12-24). */
export default function NuevoWidget() {
  const [abierto, setAbierto] = useState(false)
  const [pedido, setPedido] = useState('')
  const [armado, setArmado] = useState<{ receta: Receta; vista: Pintado } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, iniciar] = useTransition()

  const reiniciar = () => {
    setAbierto(false)
    setPedido('')
    setArmado(null)
    setError(null)
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="tactil flex min-h-12 w-full items-center justify-center gap-2 rounded-[18px] border border-dashed border-borde-fuerte text-[15px] font-bold text-texto"
      >
        <IconoAgregar tamano={16} />
        Widget
      </button>
    )
  }

  return (
    <div className="rounded-[18px] border border-acento/30 bg-superficie p-4">
      {!armado ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setError(null)
            iniciar(async () => {
              const r = await armarWidget(pedido)
              if (r.ok) setArmado({ receta: r.receta, vista: r.vista })
              else setError(r.error)
            })
          }}
        >
          <div className="flex items-center gap-2">
            <label htmlFor="pedido-widget" className="min-w-0 flex-1 text-[16px] font-bold text-texto">
              ¿Qué quieres ver?
            </label>
            <Plegar onClick={() => setAbierto(false)} />
          </div>
          <textarea
            id="pedido-widget"
            value={pedido}
            onChange={(e) => setPedido(e.target.value)}
            maxLength={300}
            rows={2}
            placeholder="las 5 canciones que más cantamos en la entrada"
            className="mt-2 w-full rounded-xl border border-borde-fuerte bg-fondo p-3 text-[16px] text-texto"
          />
          <div className="mt-1 flex flex-wrap gap-1.5">
            {IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => setPedido(idea)}
                className="tactil rounded-full bg-superficie-alta px-3 py-1 text-[12px] text-texto-tenue"
              >
                {idea}
              </button>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-peligro/15 p-3 text-[14px] text-peligro">
              {error}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="submit"
              disabled={pendiente || pedido.trim().length < 3}
              className="tactil min-h-11 flex-1 rounded-[14px] bg-acento font-bold text-sobre-acento disabled:opacity-50"
            >
              {pendiente ? 'Armando…' : 'Armar'}
            </button>
            <button
              type="button"
              onClick={reiniciar}
              className="tactil min-h-11 rounded-[14px] border border-borde-fuerte px-4 font-bold text-texto"
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div>
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 text-[16px] font-bold text-texto">{armado.receta.nombre}</p>
            <Plegar onClick={() => setAbierto(false)} />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {chipsDeReceta(armado.receta).map((c) => (
              <span key={c.etiqueta} className="rounded-full bg-superficie-alta px-2.5 py-0.5 text-[12px] text-texto-tenue">
                {c.etiqueta} <b className="text-acento">{c.valor}</b>
              </span>
            ))}
          </div>
          <VistaPrevia vista={armado.vista} />
          {error && <p role="alert" className="mt-2 text-[14px] text-peligro">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={pendiente}
              onClick={() =>
                iniciar(async () => {
                  const r = await guardarWidget(armado.receta, pedido)
                  if (r.ok) reiniciar()
                  else setError(r.error)
                })
              }
              className="tactil min-h-11 flex-1 rounded-[14px] bg-acento font-bold text-sobre-acento"
            >
              Guardar en Hoy
            </button>
            <button
              type="button"
              onClick={() => setArmado(null)}
              className="tactil min-h-11 rounded-[14px] border border-borde-fuerte px-4 font-bold text-texto"
            >
              Reformular
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function VistaPrevia({ vista }: { vista: Pintado }) {
  if (vista.forma === 'lecturas') return <VistaLecturas partes={vista.partes} fuente={vista.fuente} />
  if (vista.forma === 'numero')
    return (
      <p className="mt-3 text-texto">
        <b className="text-[28px]">{vista.valor}</b> <span className="text-texto-tenue">{vista.leyenda}</span>
      </p>
    )
  if (vista.filas.length === 0) return <p className="mt-3 text-[14px] text-texto-tenue">Por ahora no hay nada que mostrar.</p>
  return (
    <ol className="mt-3">
      {vista.filas.map((f, i) => (
        <li key={f.id} className="flex gap-3 border-b border-borde py-1.5 text-[14px] last:border-b-0">
          {vista.forma === 'ranking' && <span className="w-5 text-right font-bold text-acento">{i + 1}</span>}
          <span className="min-w-0 flex-1 truncate text-texto">{f.texto}</span>
          {f.detalle && <span className="text-texto-tenue">{f.detalle}</span>}
        </li>
      ))}
    </ol>
  )
}

/** Pliega la tarjeta y deja lo escrito: al volver a tocar «+ Widget» sigue ahí. */
function Plegar({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Plegar"
      aria-expanded
      className="tactil -mr-2 grid size-10 shrink-0 place-items-center rounded-full text-texto-tenue"
    >
      <span aria-hidden className="rotate-180">▾</span>
    </button>
  )
}
