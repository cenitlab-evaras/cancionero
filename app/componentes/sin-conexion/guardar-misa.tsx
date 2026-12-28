'use client'

import { useEffect, useState } from 'react'
import { leerGuardadas } from '@/lib/motores/sin-conexion'
import { guardarMisa, misasGuardadas, registrarTrabajador } from '@/lib/sin-conexion-almacen'
import { IconoListo } from '../iconos'

/**
 * Guarda sola la misa que se abre, para leerla sin señal (piloto, P17 del
 * grilling: «sola al abrir la misa»). Pide el paquete en segundo plano —la
 * página ya se pintó— y avisa «Lista sin conexión» cuando quedó guardada.
 *
 * Solo se monta para la misa de hoy o una que viene; la ruta igual lo vuelve a
 * comprobar y responde 204 a las demás.
 */
export default function GuardarMisaSinConexion({
  misaId,
  className = 'mt-1 text-sm',
  silencioso = false,
}: {
  misaId: string
  /** Margen y tamaño, según dónde se dibuje el aviso. */
  className?: string
  /** 2026-12-27 · Guarda igual, pero sin el aviso «Lista sin conexión». */
  silencioso?: boolean
}) {
  const [lista, setLista] = useState(false)

  useEffect(() => {
    registrarTrabajador()
    const ctrl = new AbortController()
    fetch(`/api/misas/${misaId}/sin-conexion`, { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => (r.status === 200 ? r.text() : null))
      .then((texto) => {
        // Lo que llega pasa por la misma validación que lo que se lee después.
        const [misa] = leerGuardadas(texto ? `[${texto}]` : null)
        if (misa && guardarMisa(misa)) setLista(true)
      })
      .catch(() => {
        if (ctrl.signal.aborted) return
        // Sin red: si ya estaba guardada de antes, sigue lista.
        if (misasGuardadas().some((m) => m.misaId === misaId)) setLista(true)
      })
    return () => ctrl.abort()
  }, [misaId])

  if (!lista || silencioso) return null
  return (
    <p role="status" className={`flex items-center gap-1.5 text-texto-tenue ${className}`}>
      <IconoListo tamano={16} className="shrink-0" />
      Lista sin conexión
    </p>
  )
}
