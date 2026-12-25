'use client'

import { clasesBotonIcono } from './boton-icono'
import { IconoContraste, IconoLuna, IconoSol } from './iconos'
import { COLOR_BARRA, COOKIE_TEMA, esTema, siguienteTema, type Tema } from './tema'

/**
 * El sol y la luna: cambia entre el tema oscuro y el claro.
 *
 * No tiene estado de React: el tema vive en `<html data-tema>` (lo pone el
 * layout desde la cookie) y el CSS muestra el ícono que toca —el sol en el
 * oscuro, la luna en el claro—. Así el servidor y el cliente dibujan lo mismo
 * y el cambio es inmediato, sin volver a pedir la página.
 */
/** Pasa al tema siguiente (Noche → Papel → Alto) y lo recuerda en la cookie. */
export function cambiarTema() {
  const html = document.documentElement
  const actual: Tema = esTema(html.dataset.tema) ? html.dataset.tema : 'oscuro'
  const nuevo = siguienteTema(actual)
  html.dataset.tema = nuevo
  document.cookie = `${COOKIE_TEMA}=${nuevo}; path=/; max-age=31536000; samesite=lax`
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[nuevo])
}

/** El ícono del tema EN EL QUE se está, no al que va: sol en Noche, luna en
 * Papel y el círculo medio lleno en Alto (2026-11-25). Solo CSS, sin estado. */
export function IconoTemaActual() {
  return (
    <>
      <span className="contents claro:hidden alto:hidden">
        <IconoSol />
      </span>
      <span className="hidden claro:contents alto:hidden">
        <IconoLuna />
      </span>
      <span className="hidden alto:contents">
        <IconoContraste />
      </span>
    </>
  )
}

export default function ConmutadorTema({ className = '' }: { className?: string }) {
  return (
    <button type="button" onClick={cambiarTema} className={clasesBotonIcono('plano', className)}>
      <IconoTemaActual />
      <span className="sr-only">Cambiar el tema</span>
    </button>
  )
}
