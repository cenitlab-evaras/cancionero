import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { contarPendientes, origenes, solicitudes, type SolicitudFila } from '@/lib/datos/solicitudes'
import { haceCuanto } from '@/lib/motores/fecha'
import { leerRespuesta } from '@/lib/motores/solicitud'
import Cabecera from '@/app/componentes/cabecera'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoSeguir, IconoVolver } from '@/app/componentes/iconos'
import { Respuesta, SinAcceso, EtiquetaEstado } from './piezas'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Solicitudes') }

/**
 * La bandeja de solicitudes del bot — spec 2026-12-20-qr-bot-solicitudes §5.
 *
 * Pendientes primero (la más vieja arriba: es la que lleva más esperando) y
 * Resueltas aparte. Cada fila lleva lo que el admin necesita para decidir sin
 * abrirla: nombre, rol, coro, ciudad, integrantes, origen y hace cuánto llegó.
 */
export default async function SolicitudesPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string | string[] }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')
  if (!puede(sesion.sujeto, 'resolver_solicitud')) return <SinAcceso sesion={sesion} />

  const vista = (await searchParams).vista === 'resueltas' ? 'resueltas' : 'pendientes'
  const [filas, pendientes, listaOrigenes] = await Promise.all([
    solicitudes(vista),
    contarPendientes(),
    origenes(),
  ])
  const nombreOrigen = new Map(listaOrigenes.map((o) => [o.codigo, o.nombre]))
  const ahora = new Date()

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-2 pb-10">
        <div className="-ml-3 pt-2">
          <EnlaceIcono href="/admin/perfiles" etiqueta="Volver a Cuentas y coros">
            <IconoVolver />
          </EnlaceIcono>
        </div>

        <h1 className="titulo-pantalla mt-1 leading-tight">Solicitudes</h1>
        <p className="mt-2 max-w-prose text-sm text-texto-tenue">
          Quienes escribieron al WhatsApp del Cancionero y esperan entrar.
        </p>

        <Link
          href="/admin/solicitudes/origenes"
          className="tactil mt-2 -ml-1 inline-flex min-h-11 items-center px-1 text-sm text-acento underline underline-offset-2"
        >
          Orígenes del QR
        </Link>

        <Pestanas vista={vista} pendientes={pendientes} />

        {filas.length === 0 ? (
          <p className="mt-6 max-w-prose text-sm text-texto-tenue">
            {vista === 'pendientes'
              ? 'No hay solicitudes esperando.'
              : 'Todavía no has resuelto ninguna solicitud.'}
          </p>
        ) : (
          <ul className="mt-4 border-t border-borde">
            {filas.map((s) => (
              <Fila
                key={s.id}
                s={s}
                origen={s.origenCodigo ? (nombreOrigen.get(s.origenCodigo) ?? s.origenCodigo) : null}
                cuando={haceCuanto(vista === 'resueltas' ? (s.resueltaEn ?? s.creadaEn) : s.creadaEn, ahora)}
                resuelta={vista === 'resueltas'}
              />
            ))}
          </ul>
        )}
      </main>
    </>
  )
}

function Pestanas({ vista, pendientes }: { vista: 'pendientes' | 'resueltas'; pendientes: number }) {
  const base =
    'tactil inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold transition-colors'
  const activo = 'bg-acento text-sobre-acento'
  const inactivo = 'text-texto-tenue hover:text-texto'
  return (
    <nav
      aria-label="Qué solicitudes ver"
      className="mt-4 grid grid-cols-2 gap-1 rounded-full border border-borde-fuerte bg-superficie p-1"
    >
      <Link
        href="/admin/solicitudes"
        aria-current={vista === 'pendientes' ? 'page' : undefined}
        className={`${base} ${vista === 'pendientes' ? activo : inactivo}`}
      >
        Pendientes
        {pendientes > 0 && (
          <>
            <span aria-hidden className="font-normal">
              {pendientes}
            </span>
            <span className="sr-only">{`: ${pendientes}`}</span>
          </>
        )}
      </Link>
      <Link
        href="/admin/solicitudes?vista=resueltas"
        aria-current={vista === 'resueltas' ? 'page' : undefined}
        className={`${base} ${vista === 'resueltas' ? activo : inactivo}`}
      >
        Resueltas
      </Link>
    </nav>
  )
}

function Fila({
  s,
  origen,
  cuando,
  resuelta,
}: {
  s: SolicitudFila
  origen: string | null
  cuando: string
  resuelta: boolean
}) {
  const rol = leerRespuesta('rol', s.rolDeclarado)
  const integrantes = leerRespuesta('integrantes', s.integrantes)

  return (
    <li className="border-b border-borde/70">
      <Link
        href={`/admin/solicitudes/${s.id}`}
        className="tactil -mx-2 flex min-h-14 items-center gap-3 rounded-lg px-2 py-3 hover:bg-superficie"
      >
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline justify-between gap-3">
            <span className="truncate font-semibold">
              {s.nombre ?? <span data-privado>+{s.telefono}</span>}
            </span>
            <span className="shrink-0 text-[12.5px] text-texto-tenue">{cuando}</span>
          </span>
          <span className="mt-0.5 block text-sm text-texto-tenue">
            {rol ? <Respuesta r={rol} /> : 'Sin rol'}
            {' · '}
            {s.coroNombre ?? 'sin coro'}
            {s.ciudad ? ` · ${s.ciudad}` : ''}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-texto-tenue">
            {integrantes && (
              <span>
                <Respuesta r={integrantes} />
                {!integrantes.revisar && ' personas'}
              </span>
            )}
            <span>{origen ? `Desde ${origen}` : 'Sin origen'}</span>
            {resuelta && <EtiquetaEstado estado={s.estado} />}
          </span>
        </span>
        <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
      </Link>
    </li>
  )
}
