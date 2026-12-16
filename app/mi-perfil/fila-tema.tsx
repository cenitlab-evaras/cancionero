'use client'

import { useState } from 'react'
import {
  COLOR_BARRA,
  COOKIE_TEMA,
  NOMBRES_TEMA,
  siguienteTema,
  type Tema,
} from '@/lib/motores/tema'
import { IconoSeguir } from '@/app/componentes/iconos'

/**
 * La fila «Tema» de Perfil (Escenario, 2026-12-16): un toque avanza la rueda
 * Noche → Papel → Alto → Noche, igual que el sol/luna de antes, pero dicha con
 * el nombre del tema. El tema vive en `<html data-tema>` y en la cookie
 * `cantoral_tema`, para que el servidor pinte la página ya en el tema elegido.
 */
export default function FilaTema({ temaInicial }: { temaInicial: Tema }) {
  const [tema, setTema] = useState<Tema>(temaInicial)

  function cambiar() {
    const nuevo = siguienteTema(tema)
    setTema(nuevo)
    document.documentElement.dataset.tema = nuevo
    document.cookie = `${COOKIE_TEMA}=${nuevo}; path=/; max-age=31536000; samesite=lax`
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', COLOR_BARRA[nuevo])
  }

  return (
    <button
      type="button"
      onClick={cambiar}
      aria-label={`Tema: ${NOMBRES_TEMA[tema]}. Cambiar`}
      className="tactil flex min-h-11 w-full items-center gap-3 py-3 text-left"
    >
      <span className="flex-1 text-[15px] font-semibold text-texto">Tema</span>
      <span className="text-[13px] text-texto-tenue">{NOMBRES_TEMA[tema]}</span>
      <IconoSeguir tamano={16} className="shrink-0 text-texto-tenue" />
    </button>
  )
}
