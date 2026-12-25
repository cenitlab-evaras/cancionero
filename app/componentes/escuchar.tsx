'use client'

import { useId, useState } from 'react'
import type { Referencia } from '@/lib/motores/referencia'
import { Button, buttonVariants } from '@/components/ui/button'
import { IconoDesplegar, IconoEscuchar, IconoExterno } from './iconos'

/**
 * «Escuchar» (2026-12-25, docs/superpowers/specs/2026-12-25-lectura-acordesweb-design.md §2):
 * el audio o video de referencia que pegó quien dirige.
 *
 *   · YouTube: el reproductor se despliega aquí mismo, bajo el título, desde
 *     youtube-nocookie. El `<iframe>` se monta recién al abrir: leer el canto
 *     no carga nada de YouTube ni deja cookies.
 *   · Cualquier otro (Spotify, SoundCloud…): un enlace que se abre aparte.
 *
 * Lo que se incrusta y lo que se abre lo decide el motor `referencia.ts` en el
 * servidor; este componente solo pliega y despliega.
 */
export default function Escuchar({ referencia, titulo }: { referencia: Referencia; titulo: string }) {
  const [abierto, setAbierto] = useState(false)
  const region = useId()

  if (referencia.tipo === 'enlace') {
    return (
      <a
        href={referencia.url}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: 'outline', size: 'lg' })}
      >
        <IconoEscuchar tamano={18} data-icon="inline-start" />
        Escuchar en {referencia.sitio}
        <IconoExterno tamano={16} data-icon="inline-end" className="text-texto-tenue" />
        <span className="sr-only"> (se abre en otra pestaña)</span>
      </a>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button
          variant="outline"
          size="lg"
          aria-expanded={abierto}
          aria-controls={region}
          onClick={() => setAbierto((v) => !v)}
        >
          <IconoEscuchar tamano={18} data-icon="inline-start" />
          {abierto ? 'Ocultar el video' : 'Escuchar'}
          <IconoDesplegar
            tamano={16}
            data-icon="inline-end"
            className={`text-texto-tenue transition-transform duration-150 motion-reduce:transition-none ${abierto ? 'rotate-180' : ''}`}
          />
        </Button>
        {abierto && (
          <a
            href={referencia.url}
            target="_blank"
            rel="noopener noreferrer"
            className="tactil inline-flex items-center gap-1 text-sm text-texto-tenue underline underline-offset-2 hover:text-texto"
          >
            Abrir en YouTube
            <IconoExterno tamano={14} />
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        )}
      </div>
      <div id={region} hidden={!abierto}>
        {abierto && (
          <iframe
            src={referencia.embed}
            title={`Video de referencia: ${titulo}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            loading="lazy"
            className="aspect-video w-full max-w-xl rounded-lg border border-borde bg-superficie"
          />
        )}
      </div>
    </div>
  )
}
