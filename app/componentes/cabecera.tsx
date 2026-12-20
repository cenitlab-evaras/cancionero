import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import type { SesionCantoral } from '@/lib/sesion'
import EscudoCoro from './escudo-coro'
import BarraNav from './barra-nav'

/**
 * La cabecera Escenario, en todas las pantallas (2026-12-16 · Fase 3).
 *
 * Escudo del coro + nombre + acción opcional + avatar/inicial que enlaza a
 * `/mi-perfil`. Sin etiqueta de rol, sin sol/luna y sin buscador global: el
 * tema se cambia en Perfil y la búsqueda vive en cada pantalla que la tiene.
 *
 * El admin sin coro ve el logo de la app y «Cancionero»; su casa está en la
 * barra (Cuentas y coros · Más). La prop `buscador` queda como no-op para no
 * romper las llamadas existentes; la acción opcional (p. ej. el «?» de Hoy)
 * mide 44 px como los demás controles.
 */
export default function Cabecera({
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
  const inicial = (sesion.nombre?.trim() || sesion.email).slice(0, 1).toUpperCase()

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
            {coro?.nombre ?? 'Cancionero'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {acciones}
          <Link
            href="/mi-perfil"
            aria-label="Tu perfil"
            className="tactil grid size-11 shrink-0 place-items-center rounded-full border border-borde-fuerte bg-superficie text-[13px] font-bold text-texto"
          >
            {inicial}
          </Link>
        </div>
      </header>

      <BarraNav sesion={sesion} />
    </>
  )
}
