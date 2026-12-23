import Image from 'next/image'
import type { ReactNode } from 'react'
import type { SesionCantoral } from '@/lib/sesion'
import { contarNuevos } from '@/lib/datos/feedback'
import { contarPendientes } from '@/lib/datos/solicitudes'
import { puede } from '@/lib/permisos'
import EscudoCoro from './escudo-coro'
import BarraNav from './barra-nav'
import MenuCuenta from './menu-cuenta'
import { BotonEnviarComentario } from './feedback/disparador-feedback'
import { NOMBRE_APP } from '@/lib/marca'

/**
 * La cabecera Escenario, en todas las pantallas (2026-12-16 · Fase 3).
 *
 * Escudo del coro + nombre + acción opcional + «Enviar comentario» (ícono
 * siempre a la vista, como en crm-mj y el ERP) + avatar/inicial que abre el
 * menú de la cuenta (Mi perfil · Enviar comentario · y, para el admin,
 * Comentarios recibidos y Solicitudes, con un punto si hay algo nuevo —
 * 2026-12-22). Sin
 * etiqueta de rol, sin sol/luna y sin buscador global: el tema se cambia en
 * Perfil y la búsqueda vive en cada pantalla que la tiene.
 *
 * El admin sin coro ve el ícono y el nombre de la app (CantaCenit); su casa está en la
 * barra (Cuentas y coros · Más). La prop `buscador` queda como no-op para no
 * romper las llamadas existentes; la acción opcional (p. ej. el «?» de Hoy)
 * mide 44 px como los demás controles.
 */
export default async function Cabecera({
  sesion,
  acciones,
}: {
  sesion: SesionCantoral
  /** No-op desde la Fase 3: la búsqueda global se retiró. */
  buscador?: boolean
  /**
   * Una acción propia de la pantalla, junto al avatar. Opcional; cada isla
   * que se pase acá tiene que medir 44 px como los demás controles.
   */
  acciones?: ReactNode
}) {
  const coro = sesion.coroActivo
  const nombre = sesion.nombre?.trim() || sesion.email
  const inicial = nombre.slice(0, 1).toUpperCase()
  const esAdmin = sesion.sujeto.rol === 'admin' && sesion.sujeto.aprobado
  // 0 para quien no es admin, sin consultar (`contarNuevos` lo corta).
  // Solicitudes del QR/bot que esperan (piloto, 2026-12-22): el mismo punto del
  // avatar avisa. Un fallo al contar no rompe la cabecera: se muestra 0.
  const verSolicitudes = puede(sesion.sujeto, 'resolver_solicitud')
  const [nuevos, solicitudes] = await Promise.all([
    esAdmin ? contarNuevos() : Promise.resolve(0),
    verSolicitudes ? contarPendientes().catch(() => 0) : Promise.resolve(0),
  ])
  const rol =
    coro?.rolLocal === 'director'
      ? 'Director'
      : coro?.rolLocal === 'miembro'
        ? 'Miembro'
        : esAdmin
          ? 'Admin'
          : null
  const linea = [rol, coro?.nombre ?? NOMBRE_APP].filter(Boolean).join(' · ')

  return (
    <>
      <header className="flex items-center justify-between px-5 pt-5 pb-1">
        <div className="flex min-w-0 items-center gap-2.5">
          {coro ? (
            <EscudoCoro coroId={coro.id} nombre={coro.nombre} tamano={36} />
          ) : (
            <Image
              src="/iconos/icono-192.png"
              alt=""
              width={36}
              height={36}
              className="shrink-0 rounded-full object-cover"
              priority
            />
          )}
          <p className="truncate text-[13px] font-semibold tracking-wide text-texto">
            {coro?.nombre ?? NOMBRE_APP}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {acciones}
          {/* Comentario siempre a la vista, al lado del avatar (patrón de crm-mj y el ERP). */}
          <BotonEnviarComentario />
          <MenuCuenta
            inicial={inicial}
            nombre={nombre}
            linea={linea}
            nuevos={nuevos}
            solicitudes={solicitudes}
            verSolicitudes={verSolicitudes}
            esAdmin={esAdmin}
          />
        </div>
      </header>

      <BarraNav sesion={sesion} />
    </>
  )
}
