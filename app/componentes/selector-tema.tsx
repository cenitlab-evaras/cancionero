'use client'

import { useEffect, useRef, useState } from 'react'
import { COLOR_BARRA, COOKIE_TEMA, TEMAS, type Tema } from './tema'

const NOMBRE: Record<Tema, string> = {
  oscuro: 'Noche',
  claro: 'Papel',
  alto: 'Alto',
}

/**
 * Los tres temas, con nombre (2026-11-25).
 *
 * En una pantalla mínima el conmutador de la cabecera no alcanza: quien eligió
 * el alto contraste tiene que poder volver sin adivinar un ícono. Los nombres
 * son los de la escena del producto —Noche, Papel— y «Alto» para el tercero.
 */
export default function SelectorTema({ actual }: { actual: Tema }) {
  const [elegido, setElegido] = useState(actual)
  // El primer render no tiene que reescribir la cookie: el tema ya está puesto
  // por el layout. A partir del primer toque, cada cambio se aplica al DOM.
  const primera = useRef(true)

  useEffect(() => {
    if (primera.current) {
      primera.current = false
      return
    }
    document.documentElement.dataset.tema = elegido
    document.cookie = `${COOKIE_TEMA}=${elegido}; path=/; max-age=31536000; samesite=lax`
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', COLOR_BARRA[elegido])
  }, [elegido])

  return (
    <div className="px-2 py-2">
      <p className="text-sm text-texto-tenue">Tema</p>
      <div
        role="group"
        aria-label="Tema"
        className="mt-1 grid grid-cols-3 gap-1 rounded-full border border-borde bg-superficie p-1"
      >
        {TEMAS.map((tema) => {
          const activo = elegido === tema
          return (
            <button
              key={tema}
              type="button"
              aria-pressed={activo}
              onClick={() => setElegido(tema)}
              className={`tactil inline-flex items-center justify-center rounded-full px-3 text-sm ${
                activo
                  ? 'bg-acento font-semibold text-sobre-acento'
                  : 'text-texto hover:bg-superficie-alta active:bg-borde'
              }`}
            >
              {NOMBRE[tema]}
            </button>
          )
        })}
      </div>
    </div>
  )
}
