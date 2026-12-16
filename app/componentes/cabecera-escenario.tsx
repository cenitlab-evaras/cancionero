import Link from 'next/link'
import type { SesionCantoral } from '@/lib/sesion'
import BarraNav from './barra-nav'
import EscudoCoro from './escudo-coro'

/**
 * La cabecera de las pantallas del miembro en la dirección Escenario
 * (2026-12-16): el escudo del coro, su nombre y el acceso al Perfil.
 *
 * No lleva nivel, rol, tema ni ayuda: el tema se cambia en Perfil y la
 * interfaz del miembro no muestra niveles. El avatar es la inicial de la
 * persona y enlaza a `/mi-perfil`.
 */
export default function CabeceraEscenario({ sesion }: { sesion: SesionCantoral }) {
  const coro = sesion.coroActivo
  const inicial = (sesion.nombre?.trim() || sesion.email).slice(0, 1).toUpperCase()

  return (
    <>
      <header className="flex items-center justify-between px-5 pt-5 pb-1">
        <div className="flex min-w-0 items-center gap-2.5">
          {coro && <EscudoCoro coroId={coro.id} nombre={coro.nombre} tamano={36} />}
          <p className="truncate text-[13px] font-semibold tracking-wide text-texto">
            {coro?.nombre ?? 'Cantoral'}
          </p>
        </div>
        <Link
          href="/mi-perfil"
          aria-label="Tu perfil"
          className="tactil grid size-11 shrink-0 place-items-center rounded-full border border-borde-fuerte bg-superficie text-[13px] font-bold text-texto"
        >
          {inicial}
        </Link>
      </header>
      <BarraNav sesion={sesion} />
    </>
  )
}
