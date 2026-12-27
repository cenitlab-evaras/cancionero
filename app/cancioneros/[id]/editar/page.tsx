import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { cantosParaCancionero, obtenerCancionero } from '@/lib/datos/cancioneros'
import Cabecera from '@/app/componentes/cabecera'
import { EnlaceIcono, clasesBotonIcono } from '@/app/componentes/boton-icono'
import { IconoVolver } from '@/app/componentes/iconos'
import ArmadorCancionero from './armador'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Armar el cancionero') }

/** Armar el cancionero: solo su dueño. */
export default async function EditarCancioneroPage({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const { id } = await params
  const cancionero = await obtenerCancionero(id, sesion.usuarioId)
  const esMio = !!cancionero && cancionero.perfilId === sesion.usuarioId

  if (!cancionero || !esMio || !puede(sesion.sujeto, 'armar_cancionero')) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-5 py-10">
          <h1 className="text-lg font-bold text-peligro">Solo quien armó este cancionero puede cambiarlo</h1>
          <Link href={cancionero ? `/cancioneros/${id}` : '/cancioneros'} className={clasesBotonIcono('borde', 'mt-6 px-4')}>
            {cancionero ? 'Ver el cancionero' : 'Volver a los cancioneros'}
          </Link>
        </main>
      </>
    )
  }

  const disponibles = await cantosParaCancionero(cancionero.coroId)

  return (
    <>
      <Cabecera sesion={sesion} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-10">
        <div className="-ml-3 flex items-center justify-between pt-2">
          <EnlaceIcono href={`/cancioneros/${cancionero.id}`} etiqueta="Ver el cancionero">
            <IconoVolver />
          </EnlaceIcono>
          <Link href={`/cancioneros/${cancionero.id}`} className={clasesBotonIcono('lleno', 'px-4 text-sm')}>
            Listo
          </Link>
        </div>
        <h1 className="titulo-pantalla mt-1 leading-tight text-balance break-words">{cancionero.titulo}</h1>
        <p className="mt-1 max-w-prose text-sm text-texto-tenue">
          Elige los cantos, ordénalos y, si quieres, fija el tono y ponles un rótulo.
        </p>
        <ArmadorCancionero
          cancioneroId={cancionero.id}
          titulo={cancionero.titulo}
          filas={cancionero.cantos}
          disponibles={disponibles}
        />
      </main>
    </>
  )
}
