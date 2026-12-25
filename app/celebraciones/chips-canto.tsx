'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Toggle } from '@/components/ui/toggle'
import { IconoListo } from '@/app/componentes/iconos'
import { marcarCelebracion, sugerirCelebracion } from './acciones'

/**
 * «Sirve para» (Matrimonio, Bautizo) en la lectura del canto (2026-12-24). El
 * director marca o desmarca; los demás sugieren (y pueden retirar su
 * sugerencia). Desde la barra C (2026-12-25) vive en el desplegable «⋯» y la
 * opción elegida va en marfil, como todo lo elegido en esa barra.
 *
 * El desplegable se desmonta al cerrarse: por eso, después de guardar, se pide
 * `router.refresh()` para que al volver a abrirlo lleguen las marcas nuevas.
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
  const router = useRouter()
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
      router.refresh()
    })

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-bold tracking-[0.12em] text-muted-foreground uppercase">Sirve para</h3>
      <div role="group" aria-label="Sirve para" className="flex flex-wrap gap-2">
        {catalogo.map((c) => {
          const marcada = marca.has(c.codigo)
          const sugerida = sug.has(c.codigo)
          const texto = marcada
            ? c.nombre
            : puedeMarcar
              ? c.nombre
              : sugerida
                ? `Sugerido para ${c.nombre.toLowerCase()}`
                : `Sugerir para ${c.nombre.toLowerCase()}`
          return (
            <Toggle
              key={c.codigo}
              variant="outline"
              size="lg"
              disabled={pendiente || (!puedeMarcar && marcada)}
              pressed={puedeMarcar ? marcada : marcada || sugerida}
              onPressedChange={() => alternar(c.codigo)}
            >
              {(marcada || sugerida) && <IconoListo tamano={16} data-icon="inline-start" />}
              {texto}
            </Toggle>
          )
        })}
      </div>
      {error && <p role="status" className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
