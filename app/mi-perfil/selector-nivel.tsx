'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { NIVELES, type Nivel } from '@/lib/motores/nivel'
import { guardarNivel } from '@/app/mas/acciones'
import TituloSeccion from '@/app/componentes/titulo-seccion'

/**
 * El nivel de detalle de la app (2026-12-05).
 *
 * Antes el cambio vivía en «Más» como un botón de ida y vuelta («Modo simple» /
 * «Volver a Normal»). Ahora es una elección visible de tres estados en Mi
 * perfil: el nivel es presentación, no permiso, y se guarda por persona.
 *
 * El patrón es el de `TamanoLetra`: optimista, con `router.refresh()` para
 * volver al valor real del servidor si el guardado falla. La action revalida el
 * layout porque el nivel cambia la barra, la cabecera y la portada.
 */
const ETIQUETAS: Record<Nivel, string> = {
  facil: 'Fácil',
  media: 'Media',
  alta: 'Alta',
}

export default function SelectorNivel({ nivel }: { nivel: Nivel }) {
  const router = useRouter()
  const [, iniciarTransicion] = useTransition()
  const [optimista, aplicarOptimista] = useOptimistic(nivel)
  const [error, setError] = useState<string | null>(null)

  function elegir(nuevo: Nivel) {
    if (nuevo === optimista) return
    setError(null)
    iniciarTransicion(async () => {
      aplicarOptimista(nuevo)
      const r = await guardarNivel({ nivel: nuevo })
      if (!r.ok) setError(r.error)
      router.refresh()
    })
  }

  return (
    <section className="mt-10 border-t border-borde pt-6" aria-labelledby="titulo-nivel">
      <TituloSeccion id="titulo-nivel">Nivel de detalle</TituloSeccion>
      <p className="mt-1 max-w-prose text-sm text-texto-tenue">
        Fácil es solo lo necesario para cantar; Alta muestra todas las herramientas del rol.
      </p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Nivel de detalle">
        {NIVELES.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={optimista === n}
            onClick={() => elegir(n)}
            className={`tactil inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors ${
              optimista === n
                ? 'border-acento font-semibold text-acento'
                : 'border-borde text-texto-tenue hover:border-borde-fuerte hover:text-texto'
            }`}
          >
            {ETIQUETAS[n]}
          </button>
        ))}
      </div>

      {error && (
        <p role="status" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </section>
  )
}
