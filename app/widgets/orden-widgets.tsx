'use client'

import { useEffect, useState } from 'react'
import { aplicarOrden, mover } from '@/lib/motores/orden-widgets'
import { IconoBajar, IconoSubir } from '@/app/componentes/iconos'

/**
 * La lista de widgets con su orden de este teléfono (2026-12-24). «Ordenar»
 * los muestra en una lista corta, con flechas para subirlos o bajarlos.
 * El orden vive en localStorage por coro: es de la pantalla, no del coro, y
 * así cada uno acomoda también los que comparte el director.
 */
export default function OrdenWidgets({
  coroId,
  items,
  pie,
}: {
  coroId: string
  items: { id: string; titulo: string; nodo: React.ReactNode }[]
  pie: React.ReactNode
}) {
  const clave = `widgets-orden:${coroId}`
  const idsServidor = items.map((i) => i.id)
  const [orden, setOrden] = useState<string[]>(idsServidor)
  const [ordenando, setOrdenando] = useState(false)
  const firma = idsServidor.join(',')

  useEffect(() => {
    let guardado: string[] = []
    try {
      guardado = JSON.parse(localStorage.getItem(clave) ?? '[]')
    } catch {}
    // Se aplica después de hidratar: el servidor no conoce este teléfono.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrden(aplicarOrden(firma ? firma.split(',') : [], Array.isArray(guardado) ? guardado : []))
  }, [clave, firma])

  const mueve = (id: string, delta: -1 | 1) => {
    const nuevo = mover(orden, id, delta)
    setOrden(nuevo)
    localStorage.setItem(clave, JSON.stringify(nuevo))
  }

  const porId = new Map(items.map((i) => [i.id, i]))
  const visibles = aplicarOrden(idsServidor, orden).map((id) => porId.get(id)!)

  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">Tus widgets</h2>
        {items.length > 1 && (
          <button
            type="button"
            onClick={() => setOrdenando(!ordenando)}
            className="tactil min-h-9 rounded-full px-3 text-[13px] font-bold text-acento"
          >
            {ordenando ? 'Listo' : 'Ordenar'}
          </button>
        )}
      </div>
      <div className="mt-2 grid gap-3">
        {ordenando ? (
          <ol className="rounded-[18px] border border-borde bg-superficie px-2">
            {visibles.map((w, i) => (
              <li key={w.id} className="flex items-center gap-2 border-b border-borde py-1.5 pl-2 last:border-b-0">
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-texto">{w.titulo}</span>
                <button
                  type="button"
                  onClick={() => mueve(w.id, -1)}
                  disabled={i === 0}
                  aria-label={`Subir ${w.titulo}`}
                  className="tactil grid size-11 place-items-center rounded-full text-texto disabled:opacity-30"
                >
                  <IconoSubir tamano={18} />
                </button>
                <button
                  type="button"
                  onClick={() => mueve(w.id, 1)}
                  disabled={i === visibles.length - 1}
                  aria-label={`Bajar ${w.titulo}`}
                  className="tactil grid size-11 place-items-center rounded-full text-texto disabled:opacity-30"
                >
                  <IconoBajar tamano={18} />
                </button>
              </li>
            ))}
          </ol>
        ) : (
          visibles.map((w) => <div key={w.id}>{w.nodo}</div>)
        )}
        {!ordenando && pie}
      </div>
    </>
  )
}
