'use client'

import { useEffect, useState } from 'react'
import { leerCancionerosGuardados } from '@/lib/motores/cancionero'
import { cancionerosGuardados, guardarCancionero, registrarTrabajador } from '@/lib/sin-conexion-almacen'
import { IconoListo } from '../iconos'

/**
 * Guarda solo el cancionero que se abre, para leerlo sin señal (igual que
 * `guardar-misa.tsx`). Lo puede guardar el dueño y quien lo recibió con cuenta;
 * el enlace público no.
 */
export default function GuardarCancioneroSinConexion({
  cancioneroId,
  version,
  className = 'mt-1 text-sm',
}: {
  cancioneroId: string
  /** Cambia cuando cambia el cancionero (para volver a guardarlo). */
  version: string
  className?: string
}) {
  const [listo, setListo] = useState(false)

  useEffect(() => {
    registrarTrabajador()
    const ctrl = new AbortController()
    fetch(`/api/cancioneros/${cancioneroId}/sin-conexion`, { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => (r.status === 200 ? r.text() : null))
      .then((texto) => {
        const [c] = leerCancionerosGuardados(texto ? `[${texto}]` : null)
        if (c && guardarCancionero(c)) setListo(true)
      })
      .catch(() => {
        if (ctrl.signal.aborted) return
        if (cancionerosGuardados().some((c) => c.cancioneroId === cancioneroId)) setListo(true)
      })
    return () => ctrl.abort()
  }, [cancioneroId, version])

  if (!listo) return null
  return (
    <p role="status" className={`flex items-center gap-1.5 text-texto-tenue ${className}`}>
      <IconoListo tamano={16} className="shrink-0" />
      Listo sin conexión
    </p>
  )
}
