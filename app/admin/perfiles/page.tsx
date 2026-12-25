import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { corosDeLaInstalacion, perfilesConVinculo } from '@/lib/datos/gobierno'
import { invitacionesPendientes } from '@/lib/datos/invitaciones'
import { contarPendientes } from '@/lib/datos/solicitudes'
import { IconoGasto, IconoSeguir } from '@/app/componentes/iconos'
import Cabecera from '@/app/componentes/cabecera'
import PanelAdmin from './panel'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Cuentas y coros') }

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
  const verSolicitudes = puede(sesion.sujeto, 'resolver_solicitud')
  const [perfiles, coros, invitaciones, solicitudes] = await Promise.all([
    perfilesConVinculo(sesion.coroActivo?.id ?? '00000000-0000-0000-0000-000000000000'),
    corosDeLaInstalacion(),
    invitacionesPendientes(null),
    verSolicitudes ? contarPendientes() : Promise.resolve(0),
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

        {/* Las solicitudes del bot (2026-12-20): la puerta a la bandeja, con
            cuántas esperan. */}
        {verSolicitudes && (
          <Link
            href="/admin/solicitudes"
            className="tactil mt-5 flex min-h-14 items-center gap-3 rounded-[18px] border border-borde bg-superficie px-4 py-2 hover:bg-superficie-alta"
          >
            <span className="min-w-0 flex-1 font-semibold">
              Solicitudes
              <span className="font-normal text-texto-tenue">
                {' · '}
                {solicitudes === 0
                  ? 'ninguna esperando'
                  : solicitudes === 1
                    ? '1 esperando'
                    : `${solicitudes} esperando`}
              </span>
            </span>
            <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
          </Link>
        )}

        {/* El gasto de IA y sus topes (2026-12-25): la otra herramienta de la
            instalación, solo del admin. */}
        {puede(sesion.sujeto, 'administrar_ia') && (
          <Link
            href="/admin/ia"
            className="tactil mt-2 flex min-h-14 items-center gap-3 rounded-[18px] border border-borde bg-superficie px-4 py-2 hover:bg-superficie-alta"
          >
            <IconoGasto tamano={20} className="shrink-0 text-texto-tenue" />
            <span className="min-w-0 flex-1 font-semibold">Gasto de IA</span>
            <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
          </Link>
        )}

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
