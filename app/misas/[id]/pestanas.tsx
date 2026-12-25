'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { pestanaDe, type Pestana } from '@/lib/motores/detalle-celebracion'

/**
 * Cantos · Lecturas · Quién va (dirección C, 2026-12-25).
 *
 * La pestaña elegida vive en la URL (`?pestana=lecturas|quien`; Cantos, la
 * inicial, sin parámetro) para que «atrás» y recargar la respeten. Se cambia
 * con `history.pushState`, que Next integra con `useSearchParams`: no hay ida
 * al servidor, y el botón atrás del navegador vuelve a la pestaña anterior.
 *
 * Los tres paneles llegan ya dibujados desde el servidor.
 */
export function cambiarPestana(pestana: Pestana, params: URLSearchParams, ruta: string) {
  const p = new URLSearchParams(params)
  if (pestana === 'cantos') p.delete('pestana')
  else p.set('pestana', pestana)
  const q = p.toString()
  window.history.pushState(null, '', q ? `${ruta}?${q}` : ruta)
}

export default function Pestanas({
  pestanas,
}: {
  pestanas: { valor: Pestana; texto: string; cuenta: number | null; panel: ReactNode }[]
}) {
  const params = useSearchParams()
  const ruta = usePathname()
  const actual = pestanaDe(params.get('pestana'))

  return (
    <Tabs value={actual} onValueChange={(v) => cambiarPestana(pestanaDe(v as string), params, ruta)} className="mt-5 gap-0">
      <TabsList
        variant="line"
        aria-label="Partes de la celebración"
        className="h-auto w-full justify-start gap-0 rounded-none border-b border-borde p-0 group-data-horizontal/tabs:h-auto"
      >
        {pestanas.map((p) => (
          <TabsTrigger
            key={p.valor}
            value={p.valor}
            className="h-11 flex-1 gap-2 rounded-none border-0 px-2 text-sm font-medium text-texto-tenue hover:text-texto data-active:font-bold data-active:text-texto group-data-horizontal/tabs:after:bottom-[-1px] group-data-horizontal/tabs:after:h-[3px] group-data-horizontal/tabs:after:bg-texto sm:flex-none sm:px-4 dark:data-active:border-0"
          >
            {p.texto}
            {p.cuenta !== null && (
              <span className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-superficie-alta px-1.5 text-xs font-medium text-texto-tenue">
                <span aria-hidden>{p.cuenta}</span>
                <span className="sr-only">{`, ${p.cuenta}`}</span>
              </span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
      {pestanas.map((p) => (
        <TabsContent key={p.valor} value={p.valor} className="pt-2 text-base">
          {p.panel}
        </TabsContent>
      ))}
    </Tabs>
  )
}
