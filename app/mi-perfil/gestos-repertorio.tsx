'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconoDesplegar } from '@/app/componentes/iconos'
import { esAccionGesto, type AccionGesto, type LadoGesto } from '@/lib/motores/gestos-repertorio'
import { guardarGesto } from './acciones'

/**
 * «Gestos del repertorio» en Perfil (2026-12-27): qué hace deslizar una fila
 * del repertorio a cada lado. Las opciones las arma el motor según el rol (el
 * servidor las pasa ya filtradas) y la action vuelve a validarlas.
 *
 * Se pinta al instante y, si no se guarda, vuelve atrás y lo dice.
 */
const LADOS: { lado: LadoGesto; texto: string }[] = [
  { lado: 'derecha', texto: 'Deslizar a la derecha →' },
  { lado: 'izquierda', texto: 'Deslizar a la izquierda ←' },
]

export default function GestosRepertorio({
  opciones,
  actuales,
}: {
  opciones: { valor: AccionGesto; etiqueta: string }[]
  actuales: Record<LadoGesto, AccionGesto>
}) {
  const router = useRouter()
  const [valores, setValores] = useState(actuales)
  const [error, setError] = useState<string | null>(null)
  const [, empezar] = useTransition()
  const etiqueta = (v: AccionGesto) => opciones.find((o) => o.valor === v)?.etiqueta ?? v

  function elegir(lado: LadoGesto, accion: AccionGesto) {
    const antes = valores[lado]
    if (antes === accion) return
    setError(null)
    setValores((v) => ({ ...v, [lado]: accion }))
    empezar(async () => {
      const r = await guardarGesto({ lado, accion })
      if (!r.ok) {
        setValores((v) => ({ ...v, [lado]: antes }))
        setError(r.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <>
      {LADOS.map(({ lado, texto }) => (
        <DropdownMenu key={lado}>
          <DropdownMenuTrigger
            aria-label={`${texto.replace(/ [→←]$/, '')}: ${etiqueta(valores[lado])}. Cambiar`}
            className="tactil flex min-h-11 w-full items-center gap-3 py-3 text-left"
          >
            <span className="flex-1 text-[15px] font-semibold text-texto">{texto}</span>
            <span className="max-w-[45%] truncate text-right text-[13px] text-texto-tenue">
              {etiqueta(valores[lado])}
            </span>
            <IconoDesplegar tamano={16} className="shrink-0 text-texto-tenue" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={4} className="w-auto min-w-[260px] max-w-[calc(100vw-2rem)]">
            <DropdownMenuRadioGroup
              value={valores[lado]}
              onValueChange={(v) => {
                if (esAccionGesto(v)) elegir(lado, v)
              }}
            >
              {opciones.map((o) => (
                <DropdownMenuRadioItem key={o.valor} value={o.valor} className="min-h-11 text-[0.9375rem]">
                  {o.etiqueta}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ))}
      {error && (
        <p role="alert" className="pb-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </>
  )
}
