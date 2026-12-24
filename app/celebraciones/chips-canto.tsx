'use client'

import { useState, useTransition } from 'react'
import { marcarCelebracion, sugerirCelebracion } from './acciones'

/**
 * «Celebraciones» en la lectura del canto (2026-12-24). El director marca o
 * desmarca; los demás sugieren (y pueden retirar su sugerencia).
 */
export default function ChipsCelebracion({
  cantoId,
  catalogo,
  marcadas,
  sugeridas,
  puedeMarcar,
}: {
  cantoId: string
  catalogo: { codigo: string; nombre: string }[]
  marcadas: string[]
  sugeridas: string[]
  puedeMarcar: boolean
}) {
  const [marca, setMarca] = useState(new Set(marcadas))
  const [sug, setSug] = useState(new Set(sugeridas))
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()

  if (catalogo.length === 0) return null

  const alternar = (codigo: string) =>
    empezar(async () => {
      setError(null)
      if (puedeMarcar) {
        const on = !marca.has(codigo)
        const r = await marcarCelebracion({ cantoId, celebracion: codigo }, on)
        if (!r.ok) return setError(r.error)
        const n = new Set(marca)
        if (on) n.add(codigo)
        else n.delete(codigo)
        setMarca(n)
      } else {
        const on = !sug.has(codigo)
        const r = await sugerirCelebracion({ cantoId, celebracion: codigo }, on)
        if (!r.ok) return setError(r.error)
        const n = new Set(sug)
        if (on) n.add(codigo)
        else n.delete(codigo)
        setSug(n)
      }
    })

  return (
    <div className="px-4 pt-2 pb-1">
      <p className="text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">Celebraciones</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {catalogo.map((c) => {
          const marcada = marca.has(c.codigo)
          const sugerida = sug.has(c.codigo)
          const texto = marcada
            ? `${c.nombre} ✓`
            : puedeMarcar
              ? c.nombre
              : sugerida
                ? `Sugerido para ${c.nombre.toLowerCase()}`
                : `Sugerir para ${c.nombre.toLowerCase()}`
          return (
            <button
              key={c.codigo}
              type="button"
              disabled={pendiente || (!puedeMarcar && marcada)}
              aria-pressed={puedeMarcar ? marcada : sugerida}
              onClick={() => alternar(c.codigo)}
              className={`tactil min-h-10 rounded-full border px-3.5 text-[13px] font-bold transition-colors disabled:opacity-60 ${
                marcada
                  ? 'border-exito/40 bg-exito/15 text-exito'
                  : sugerida
                    ? 'border-acento/40 bg-acento/10 text-acento'
                    : 'border-borde-fuerte text-texto-tenue'
              }`}
            >
              {texto}
            </button>
          )
        })}
      </div>
      {error && <p className="mt-1 text-[12px] text-peligro">{error}</p>}
    </div>
  )
}
