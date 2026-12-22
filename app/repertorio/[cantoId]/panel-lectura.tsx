'use client'

import { useEffect, type ReactNode } from 'react'

/**
 * El panel plegable de la lectura (Fase 2 Escenario, 2026-12-16).
 *
 * Desde la Fase 2 ya no trae su propia manija, su botón de la esquina ni los
 * bordes: la barra inferior Escenario (`BarraLecturaEscenario`) es la que abre
 * y cierra este panel con su botón «Controles». Por eso el estado es
 * CONTROLADO: la barra manda `abierto` y recibe `onCambio`.
 *
 * NO se desmonta: el auto-scroll vive adentro de `Controles`, y esconder la
 * barra no puede detener la letra que avanza sola. Cerrado se colapsa con
 * `transform` y una reja de 0fr —sin alto reservado— y queda `inert`, así el
 * teclado y el lector de pantalla no caen en controles que no se ven.
 */
export default function PanelLectura({
  children,
  abierto,
  onCambio,
}: {
  children: ReactNode
  abierto: boolean
  /** Se llama con `false` al cerrar desde afuera o con Esc, y con el estado
   * opuesto al tocar el botón de la barra. */
  onCambio: (abierto: boolean) => void
}) {
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => {
      // Los botones del cifrado no cuentan como «afuera»: abren los diagramas.
      // El botón «Controles» de la barra tampoco: el pointerdown lo cerraría y
      // el click volvería a abrirlo (D1).
      if ((e.target as HTMLElement).closest('[data-panel-lectura], [data-acorde], [data-panel-toggle]')) return
      onCambio(false)
    }
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCambio(false)
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [abierto, onCambio])

  return (
    <div
      className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
        abierto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      }`}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          id="panel-controles-lectura"
          data-panel-lectura
          // El panel nunca sale en la captura de un comentario (2026-12-22).
          data-captura="no"
          aria-hidden={!abierto}
          // `inert` en React se pasa como booleano; sin él, tab entra a lo oculto.
          inert={!abierto}
          className={`border-t border-borde bg-fondo transition-transform duration-200 ease-out motion-reduce:transition-none ${
            abierto ? '' : 'pointer-events-none translate-y-full'
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
