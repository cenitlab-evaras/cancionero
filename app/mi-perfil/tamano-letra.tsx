'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  NOMBRES_TAMANO,
  PIXELES,
  cambiarTamano,
  presetDePixeles,
} from '@/lib/motores/tamano-letra'
import { guardarTamanoLetra } from '@/app/repertorio/[cantoId]/acciones'
import { BotonIcono } from '@/app/componentes/boton-icono'

/**
 * El tamaño de letra, fuera del formulario del perfil (rediseño 2026-10-17).
 *
 * Es otra preferencia y se guarda sola, al tocar: quien ve poco no tiene que
 * agrandar, bajar hasta «Guardar mi perfil» y guardar para recién ver si le
 * sirve. Es de la PERSONA y no del coro (RN-14): la action exige
 * `guardar_preferencia_propia` y la RLS lo vuelve a exigir.
 *
 * Dirección Escenario (2026-12-16): la presentación es una fila de Perfil con
 * su nombre de preset (Pequeño 18 · Regular 22 · Grande 28) y la vista previa
 * debajo, con un verso real del cancionero y el acorde en ámbar encima.
 * `useOptimistic` + `router.refresh()`: si falla, el número vuelve solo.
 */
export default function TamanoLetra({
  tamanoLetra,
  latina = false,
}: {
  tamanoLetra: number
  /** «Acordes en Do-Re-Mi»: la vista previa usa la notación latina. */
  latina?: boolean
}) {
  const router = useRouter()
  const [, iniciarTransicion] = useTransition()
  const [optimista, aplicarOptimista] = useOptimistic(tamanoLetra)
  const [error, setError] = useState<string | null>(null)

  function cambiar(direccion: 1 | -1) {
    const nuevo = cambiarTamano(optimista, direccion)
    if (nuevo === optimista) return
    setError(null)
    iniciarTransicion(async () => {
      aplicarOptimista(nuevo)
      const r = await guardarTamanoLetra(nuevo)
      if (!r.ok) setError(r.error)
      router.refresh()
    })
  }

  return (
    <div className="py-3">
      <div className="flex items-center gap-3">
        <span className="flex-1 text-[15px] font-semibold text-texto">
          Tamaño de letra
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <BotonIcono
            etiqueta={`Achicar la letra, ahora en ${optimista}`}
            apariencia="borde"
            disabled={optimista <= PIXELES.pequeno}
            onClick={() => cambiar(-1)}
          >
            <span className="text-sm font-bold" aria-hidden>
              A
            </span>
          </BotonIcono>
          <span
            className="w-16 text-center text-[13px] tabular-nums text-texto-tenue"
            aria-live="polite"
          >
            {NOMBRES_TAMANO[presetDePixeles(optimista)]}
          </span>
          <BotonIcono
            etiqueta={`Agrandar la letra, ahora en ${optimista}`}
            apariencia="borde"
            disabled={optimista >= PIXELES.grande}
            onClick={() => cambiar(1)}
          >
            <span className="text-xl font-bold" aria-hidden>
              A
            </span>
          </BotonIcono>
        </div>
      </div>

      <p className="mt-1 text-[13px] text-texto-tenue">
        Vale para todos los cantos y para la celebración.
      </p>

      <div
        className="mt-3 overflow-hidden rounded-lg border border-borde bg-superficie px-4 py-3 font-cifrado leading-snug"
        style={{ fontSize: `${optimista}px` }}
        aria-hidden
      >
        <div className="font-semibold text-acorde">{latina ? 'Mi' : 'E'}</div>
        <div className="text-texto">Abre tu jardín,</div>
      </div>

      {error && (
        <p role="status" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </div>
  )
}
