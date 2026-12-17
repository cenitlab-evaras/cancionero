import Link from 'next/link'
import type { SesionCantoral } from '@/lib/sesion'
import { NOMBRES_NIVEL, type Nivel } from '@/lib/motores/nivel'
import Cabecera from './cabecera'
import CabeceraEscenario from './cabecera-escenario'
import { cabeceraEscenario } from '@/lib/motores/navegacion'
import BotonSubirNivel from './boton-subir-nivel'

/**
 * El portón de nivel (2026-12-05): explica por qué una pantalla no se ve y
 * ofrece subir.
 *
 * El nivel es presentación, no permiso: esta pantalla no reemplaza a la RLS ni
 * a la matriz. Si alguien llega acá por URL, igualmente no obtiene datos que su
 * rol no pueda leer; el portón solo evita la confusión de una pantalla vacía.
 *
 * Se usa desde un server component, después de `obtenerSesion()`, del vacío
 * legítimo de «sin coro» y —cuando la página lo tiene— del bloque de «sin
 * permiso»: negar el permiso no debe parecer un tema de nivel.
 */

export default function PantallaNivel({
  sesion,
  minimo,
  volverHref,
  volverTexto,
}: {
  sesion: SesionCantoral
  minimo: Nivel
  volverHref: string
  volverTexto: string
}) {
  const nombre = NOMBRES_NIVEL[minimo]
  const actual = NOMBRES_NIVEL[sesion.nivel]
  // Sin coro no hay «Mi misa» ni «Hoy» a donde volver: la casa de un usuario
  // sin coro es el selector de coros. El portón no lo deja en un callejón.
  const sinCoro = !sesion.coroActivo

  return (
    <>
      {cabeceraEscenario(sesion.sujeto, !!sesion.coroActivo) ? (
        <CabeceraEscenario sesion={sesion} />
      ) : (
        <Cabecera sesion={sesion} />
      )}
      <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
        <h1 className="titulo-pantalla leading-tight">
          Esto es parte del nivel {nombre}
        </h1>
        <p className="mt-2 max-w-prose text-sm text-texto-tenue">
          Tu nivel es {actual}. Para ver esta pantalla, sube a {nombre}.
        </p>

        <div className="mt-6">
          <BotonSubirNivel nivel={minimo} />
        </div>

        <Link
          href={sinCoro ? '/coros' : volverHref}
          className="tactil mt-4 inline-flex min-h-11 items-center text-sm text-acento underline underline-offset-2"
        >
          {sinCoro ? 'Volver a Tus coros' : volverTexto}
        </Link>
      </main>
    </>
  )
}
