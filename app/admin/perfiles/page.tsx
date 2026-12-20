import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { corosDeLaInstalacion, perfilesConVinculo } from '@/lib/datos/gobierno'
import { invitacionesPendientes } from '@/lib/datos/invitaciones'
import Cabecera from '@/app/componentes/cabecera'
import PanelAdmin from './panel'

export const metadata = { title: 'Cuentas y coros · Cancionero' }

/**
 * El portón, del lado de adentro (H7 · §8.4).
 *
 * Hasta este hito, aprobar una cuenta o crear un coro solo se podía escribiendo
 * SQL a mano. Es la pantalla que convierte el producto en algo que puede
 * recibir a alguien de verdad.
 */
export default async function AdminPerfilesPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  if (!puede(sesion.sujeto, 'aprobar_perfil')) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
          <h1 className="titulo-pantalla leading-tight text-peligro">
            Esta pantalla es de administración
          </h1>
          <p className="mt-2 max-w-prose text-sm text-texto-tenue">
            Aprobar cuentas y crear coros es trabajo de un administrador de la instalación.
          </p>
          <Link
            href="/repertorio"
            className="mt-6 inline-block text-sm text-acento underline underline-offset-2"
          >
            Volver a las canciones
          </Link>
        </main>
      </>
    )
  }

  // El coro activo solo se usa para saber el vínculo; al admin le interesan
  // todos los perfiles, pertenezcan donde pertenezcan. Las invitaciones van con
  // `null` a propósito: el admin ve todas las pendientes, no las de su coro
  // activo (la RLS recorta igual).
  const [perfiles, coros, invitaciones] = await Promise.all([
    perfilesConVinculo(sesion.coroActivo?.id ?? '00000000-0000-0000-0000-000000000000'),
    corosDeLaInstalacion(),
    invitacionesPendientes(null),
  ])

  return (
    <>
      <Cabecera sesion={sesion} />

      {/* Es la casa del admin sin coro (2026-12-02): destino de primer nivel,
          sin flecha de volver. */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-3 pb-10">
        <h1 className="titulo-pantalla leading-tight">Cuentas y coros</h1>
        <p className="mt-2 max-w-prose text-sm text-texto-tenue">
          Quién entra, con qué rol y a qué coro pertenece.
        </p>

        <PanelAdmin
          perfiles={perfiles}
          coros={coros}
          invitaciones={invitaciones}
          yoId={sesion.usuarioId}
        />
      </main>
    </>
  )
}
