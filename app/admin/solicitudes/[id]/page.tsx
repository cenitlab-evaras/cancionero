import { notFound, redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { z } from 'zod'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { origenes, solicitud } from '@/lib/datos/solicitudes'
import { corosDeLaInstalacion } from '@/lib/datos/gobierno'
import { haceCuanto } from '@/lib/motores/fecha'
import { leerRespuesta } from '@/lib/motores/solicitud'
import Cabecera from '@/app/componentes/cabecera'
import TituloSeccion from '@/app/componentes/titulo-seccion'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoVolver } from '@/app/componentes/iconos'
import { EtiquetaEstado, Respuesta, SinAcceso } from '../piezas'
import AccionesSolicitud from './acciones-solicitud'

export const metadata = { title: 'Solicitud · Cancionero' }

/**
 * El detalle de una solicitud — spec 2026-12-20-qr-bot-solicitudes §5.
 *
 * Todas las respuestas del bot y, si sigue pendiente, las tres salidas:
 * sumar como miembro, crear coro nuevo o descartar.
 */
export default async function SolicitudPage({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')
  if (!puede(sesion.sujeto, 'resolver_solicitud')) return <SinAcceso sesion={sesion} />

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) notFound()

  const [s, coros, listaOrigenes] = await Promise.all([
    solicitud(id),
    corosDeLaInstalacion(),
    origenes(),
  ])
  if (!s) notFound()

  const ahora = new Date()
  const origen = s.origenCodigo
    ? (listaOrigenes.find((o) => o.codigo === s.origenCodigo)?.nombre ?? s.origenCodigo)
    : null
  const rol = leerRespuesta('rol', s.rolDeclarado)
  const integrantes = leerRespuesta('integrantes', s.integrantes)
  const comoLlego = leerRespuesta('como_llego', s.comoLlego)
  const nombreDelCoro = new Map(coros.map((c) => [c.id, c.nombre]))

  // Por defecto, el coro del admin (hoy San José); si no tiene, el primero.
  const coroPorDefecto =
    (sesion.coroActivo && coros.some((c) => c.id === sesion.coroActivo?.id)
      ? sesion.coroActivo.id
      : coros[0]?.id) ?? ''

  const pendiente = s.estado === 'pendiente'

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-2 pb-10">
        <div className="-ml-3 pt-2">
          <EnlaceIcono
            href={pendiente ? '/admin/solicitudes' : '/admin/solicitudes?vista=resueltas'}
            etiqueta="Volver a Solicitudes"
          >
            <IconoVolver />
          </EnlaceIcono>
        </div>

        <h1 className="titulo-pantalla mt-1 leading-tight break-words">
          {s.nombre ?? `+${s.telefono}`}
        </h1>
        <p className="mt-2 text-sm text-texto-tenue">
          Llegó {haceCuanto(s.creadaEn, ahora)}
          {origen ? ` desde ${origen}` : ''}
        </p>

        <dl className="mt-5 rounded-[18px] border border-borde bg-superficie px-4">
          <Dato titulo="Correo">
            {s.email ? <span className="[overflow-wrap:anywhere]">{s.email}</span> : <Falta>Sin correo</Falta>}
          </Dato>
          <Dato titulo="WhatsApp">
            <a
              href={`https://wa.me/${s.telefono}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-acento underline underline-offset-2"
            >
              +{s.telefono}
            </a>
          </Dato>
          <Dato titulo="Rol">{rol ? <Respuesta r={rol} /> : <Falta>Sin rol</Falta>}</Dato>
          <Dato titulo="Coro">{s.coroNombre ?? <Falta>sin coro</Falta>}</Dato>
          <Dato titulo="Parroquia">{s.parroquia ?? <Falta>No la dio</Falta>}</Dato>
          <Dato titulo="Ciudad">{s.ciudad ?? <Falta>No la dio</Falta>}</Dato>
          <Dato titulo="Integrantes">
            {integrantes ? <Respuesta r={integrantes} /> : <Falta>No lo dio</Falta>}
          </Dato>
          <Dato titulo="Cómo llegó">
            {origen ? (
              `QR ${origen}`
            ) : comoLlego ? (
              <Respuesta r={comoLlego} />
            ) : (
              <Falta>No lo dio</Falta>
            )}
          </Dato>
        </dl>

        {!pendiente && (
          <>
            <TituloSeccion className="mt-8">Resolución</TituloSeccion>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-texto-tenue">
              <EtiquetaEstado estado={s.estado} />
              {s.resueltaEn && <span>{haceCuanto(s.resueltaEn, ahora)}</span>}
              {s.coroId && <span>· {nombreDelCoro.get(s.coroId) ?? 'Coro no disponible'}</span>}
            </div>
            {s.nota && <p className="mt-2 max-w-prose text-sm break-words">{s.nota}</p>}
          </>
        )}

        <AccionesSolicitud
          solicitudId={s.id}
          pendiente={pendiente}
          tieneCorreo={!!s.email}
          rolDeclarado={s.rolDeclarado}
          coros={coros.map((c) => ({ id: c.id, nombre: c.nombre }))}
          coroPorDefecto={coroPorDefecto}
          coroNombre={s.coroNombre ?? ''}
          parroquia={s.parroquia ?? ''}
        />
      </main>
    </>
  )
}

function Dato({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-borde py-3 last:border-b-0 sm:grid sm:grid-cols-[8rem_1fr] sm:gap-3">
      <dt className="text-sm text-texto-tenue">{titulo}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  )
}

function Falta({ children }: { children: ReactNode }) {
  return <span className="text-texto-tenue">{children}</span>
}
