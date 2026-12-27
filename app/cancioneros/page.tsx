import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { cancionerosParaMi, type CancioneroResumen } from '@/lib/datos/cancioneros'
import Cabecera from '@/app/componentes/cabecera'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoSeguir, IconoVolver } from '@/app/componentes/iconos'
import NuevoCancionero from './nuevo-cancionero'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Mis cancioneros') }

/**
 * Cancioneros personales (2026-12-25): los míos, los que me compartieron por
 * nombre y los compartidos con el coro. Son de cada persona, no del coro: no
 * pasan por el director ni aparecen en Celebraciones.
 */
export default async function CancionerosPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const puedeArmar = puede(sesion.sujeto, 'armar_cancionero')

  if (!sesion.coroActivo || !puedeArmar) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-5 pt-3 pb-10">
          <h1 className="titulo-pantalla leading-tight">Mis cancioneros</h1>
          <p className="mt-2 max-w-prose text-sm text-texto-tenue">
            {sesion.coroActivo
              ? 'Los cancioneros son para quienes cantan en un coro.'
              : 'Todavía no perteneces a ningún coro. Pídele a tu director que te agregue.'}
          </p>
        </main>
      </>
    )
  }

  const { mios, delCoro, conmigo } = await cancionerosParaMi(sesion.usuarioId, sesion.coroActivo.id)

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-10">
        <div className="-ml-3 pt-2">
          <EnlaceIcono href="/mi-perfil" etiqueta="Volver a tu perfil">
            <IconoVolver />
          </EnlaceIcono>
        </div>
        <h1 className="titulo-pantalla mt-1 leading-tight">Mis cancioneros</h1>
        <p className="mt-1 max-w-prose text-sm text-texto-tenue">
          Arma tus propias listas de cantos —para una misa familiar, un cumpleaños, un retiro— y
          compártelas si quieres.
        </p>

        <NuevoCancionero />

        <Seccion titulo="Mis cancioneros" cantidad={mios.length}>
          {mios.length === 0 ? (
            <p className="mt-2 text-sm text-texto-tenue">Todavía no tienes cancioneros. Crea el primero arriba.</p>
          ) : (
            mios.map((c) => <Fila key={c.id} c={c} />)
          )}
        </Seccion>

        {conmigo.length > 0 && (
          <Seccion titulo="Compartidos conmigo" cantidad={conmigo.length}>
            {conmigo.map((c) => (
              <Fila key={c.id} c={c} />
            ))}
          </Seccion>
        )}

        <Seccion titulo="Cancioneros del coro" cantidad={delCoro.length}>
          {delCoro.length === 0 ? (
            <p className="mt-2 text-sm text-texto-tenue">Nadie ha compartido un cancionero con el coro todavía.</p>
          ) : (
            delCoro.map((c) => <Fila key={c.id} c={c} />)
          )}
        </Seccion>
      </main>
    </>
  )
}

function Seccion({ titulo, cantidad, children }: { titulo: string; cantidad: number; children: React.ReactNode }) {
  return (
    <section className="pt-7">
      <h2 className="flex items-baseline justify-between gap-3 text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
        {titulo}
        <span className="font-cifrado text-[12px] font-normal tracking-normal normal-case">{cantidad}</span>
      </h2>
      <div className="mt-1">{children}</div>
    </section>
  )
}

function Fila({ c }: { c: CancioneroResumen }) {
  const detalles = [
    c.cantidad === 1 ? '1 canto' : `${c.cantidad} cantos`,
    c.dueno ? `de ${c.dueno}` : null,
    c.esMio && c.compartidoCoro ? 'compartido con el coro' : null,
    c.esMio && c.enlaceActivo ? 'enlace activo' : null,
  ].filter(Boolean)
  return (
    <Link
      href={`/cancioneros/${c.id}`}
      className="tactil flex w-full items-center gap-3 border-b border-borde py-3 text-left last:border-b-0"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] leading-tight font-bold tracking-[-0.01em] text-texto">{c.titulo}</span>
        <span className="mt-0.5 block truncate text-[13px] text-texto-tenue">{detalles.join(' · ')}</span>
      </span>
      <IconoSeguir tamano={16} className="shrink-0 text-texto-tenue" />
    </Link>
  )
}
