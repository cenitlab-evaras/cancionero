import { notFound, redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { obtenerCanto } from '@/lib/datos/repertorio'
import Cabecera from '@/app/componentes/cabecera'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoVolver } from '@/app/componentes/iconos'
import { tituloDe } from '@/lib/marca'
import Comparador from './comparador'

export const metadata = { title: tituloDe('Comparar con otra versión') }

/**
 * «Comparar con otra versión» (2026-12-25 ·
 * docs/superpowers/specs/2026-12-25-comparar-version-design.md).
 *
 * SOLO EL ADMIN (`comparar_version`). Las dos capas de §15-4: la entrada no se
 * ofrece en el «⋯» de la barra, y por URL tampoco entra. A quien no puede se le
 * responde 404 y no «no tienes permiso»: la pantalla no existe para él.
 *
 * NADA SE GUARDA: no hay acción de servidor. El cifrado viaja a la isla, que
 * compara en el navegador con el motor puro; el texto pegado vive solo en la
 * memoria de la pantalla y se pierde al salir (§18-1: la versión ajena no se
 * guarda, ni en la base ni en el navegador).
 */
export default async function CompararPage({ params }: { params: Promise<{ cantoId: string }> }) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')
  if (!puede(sesion.sujeto, 'comparar_version')) notFound()

  const { cantoId } = await params
  const canto = await obtenerCanto(cantoId)
  if (!canto) notFound()

  return (
    <>
      <Cabecera sesion={sesion} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-16">
        <div className="-ml-3 flex items-center gap-1">
          <EnlaceIcono href={`/repertorio/${canto.id}`} etiqueta="Volver al canto">
            <IconoVolver />
          </EnlaceIcono>
          <h1 className="titulo-pantalla min-w-0 leading-tight">Comparar con otra versión</h1>
        </div>
        <p className="mt-1 text-texto-tenue">{canto.titulo}</p>

        <Comparador cifrado={canto.cifrado} tonalidad={canto.tonalidadOriginal} />
      </main>
    </>
  )
}
