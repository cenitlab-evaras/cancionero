'use client'

import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

/**
 * ¿Se está imprimiendo? (2026-12-25, «Imprimir» de la barra de lectura).
 *
 * El cifrado parte los versos en JS, al ancho medido de la pantalla. La hoja
 * impresa tiene otro ancho y otra letra, así que el cifrado tiene que volver a
 * partirse ANTES de que el navegador arme la vista de impresión. `beforeprint`
 * llega justo antes y `flushSync` deja el DOM nuevo escrito al salir del
 * manejador. La consulta `print` cubre lo mismo en los navegadores que no
 * disparan `beforeprint` (y la emulación de medios de las pruebas).
 */
export function useImprimiendo(): boolean {
  const [imprimiendo, setImprimiendo] = useState(false)

  useEffect(() => {
    const poner = (valor: boolean) => flushSync(() => setImprimiendo(valor))
    const antes = () => poner(true)
    const despues = () => poner(false)
    const consulta = window.matchMedia('print')
    const alCambiar = (e: MediaQueryListEvent) => poner(e.matches)

    window.addEventListener('beforeprint', antes)
    window.addEventListener('afterprint', despues)
    consulta.addEventListener('change', alCambiar)
    return () => {
      window.removeEventListener('beforeprint', antes)
      window.removeEventListener('afterprint', despues)
      consulta.removeEventListener('change', alCambiar)
    }
  }, [])

  return imprimiendo
}
