'use client'

import { useSyncExternalStore } from 'react'
import { CONSULTA_PANTALLA_ANCHA } from '@/lib/motores/hoja-lectura'

/**
 * ¿La pantalla es ancha (≥ 1024 px)? Desde ahí se ofrecen las dos columnas de
 * la lectura (2026-12-25). Es el mismo corte que las clases `lg:` del cifrado,
 * así lo que mide JS y lo que pinta CSS no se contradicen. En el servidor y
 * en el primer render, `false`: una columna, que es lo seguro en un teléfono.
 */
function suscribir(avisar: () => void) {
  const consulta = window.matchMedia(CONSULTA_PANTALLA_ANCHA)
  consulta.addEventListener('change', avisar)
  return () => consulta.removeEventListener('change', avisar)
}

export function usePantallaAncha(): boolean {
  return useSyncExternalStore(
    suscribir,
    () => window.matchMedia(CONSULTA_PANTALLA_ANCHA).matches,
    () => false
  )
}
