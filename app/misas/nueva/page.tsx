import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import Cabecera from '@/app/componentes/cabecera'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoVolver } from '@/app/componentes/iconos'
import FormularioMisa from './formulario'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Nueva celebración') }

export default async function NuevaMisaPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  // La interfaz consulta la matriz; la RLS y la server action deciden de verdad
  // (PRD §8.3). Acá se evita mostrar un formulario que no va a poder guardar.
  if (!puede(sesion.sujeto, 'editar_misa')) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
          <h1 className="titulo-pantalla leading-tight text-peligro">
            No tienes permiso para crear misas
          </h1>
          <p className="mt-2 max-w-prose text-sm text-texto-tenue">
            Armar la celebración es trabajo del director del coro.
          </p>
          <Link
            href="/misas"
            className="mt-6 inline-block text-sm text-acento underline underline-offset-2"
          >
            Volver a las celebraciones
          </Link>
        </main>
      </>
    )
  }

  return (
    <>
      <Cabecera sesion={sesion} />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-10">
        <div className="-ml-3 pt-2">
          <EnlaceIcono href="/misas" etiqueta="Volver a las celebraciones">
            <IconoVolver />
          </EnlaceIcono>
        </div>
        <h1 className="titulo-pantalla mt-1 leading-tight">Nueva celebración</h1>
        <p className="mt-1 text-sm text-texto-tenue">
          Después le asignas un canto por momento.
        </p>
        <FormularioMisa />
      </main>
    </>
  )
}
