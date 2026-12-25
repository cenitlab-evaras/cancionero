import Link from 'next/link'
import type { ReactNode } from 'react'
import type { SesionCantoral } from '@/lib/sesion'
import { misasDelCoro, obtenerMisa } from '@/lib/datos/misas'
import { inscritosDeMisa, misasDondeVoy } from '@/lib/datos/inscripciones'
import { lecturasDeMisa } from '@/lib/datos/lecturas'
import { preferenciasDelPerfil } from '@/lib/datos/repertorio'
import { hoyISO } from '@/lib/datos/historial'
import { elegirMisaDeMiembro } from '@/lib/motores/agenda'
import { sePuedeInscribir } from '@/lib/motores/inscripcion'
import { cuantoFalta, fechaLarga } from '@/lib/motores/fecha'
import { accionPrincipal } from '@/lib/motores/portada-misa'
import { tonalidadDeLaFila } from '@/lib/motores/tono-en-la-misa'
import CabeceraEscenario from '@/app/componentes/cabecera-escenario'
import {
  IconoFavorito,
  IconoLista,
  IconoReproducir,
  IconoSeguir,
} from '@/app/componentes/iconos'
import TableroWidgets from '@/app/widgets/tablero'
import Inscripcion from './misas/[id]/inscripcion'
import BuscadorHoy from './buscador-hoy'

/**
 * «Mi misa» — la portada del miembro (dirección Escenario, 2026-12-16).
 *
 * Una sola acción manda: «Empezar» al primer canto de la misa que le toca
 * —no siempre la próxima del coro—, con su momento y su título debajo. El
 * control Voy / No voy es discreto; la lista numerada de cantos trae momento
 * litúrgico y tono, como el cancionero; abajo, la fila de lecturas. El
 * catálogo, los filtros y las herramientas del director no se promocionan acá.
 */
export default async function MiMisa({ sesion }: { sesion: SesionCantoral }) {
  const coro = sesion.coroActivo
  const hoy = hoyISO()
  const prefs = await preferenciasDelPerfil()

  const misas = coro ? await misasDelCoro(coro.id) : []
  const voy = coro ? await misasDondeVoy(sesion.usuarioId, coro.id) : []
  const elegida = elegirMisaDeMiembro(
    misas,
    voy.map((m) => m.id),
    hoy
  )
  const misa = elegida ? await obtenerMisa(elegida.id) : null

  const [inscritos, lecturas] = await Promise.all([
    misa ? inscritosDeMisa(misa.id) : Promise.resolve([]),
    misa && prefs.mostrarLecturas
      ? lecturasDeMisa(misa.id).catch(() => [])
      : Promise.resolve([]),
  ])
  const miInscripcion = misa
    ? (inscritos.find((i) => i.perfilId === sesion.usuarioId) ?? null)
    : null
  const abierta = misa ? sePuedeInscribir(misa.fecha, hoy) : false
  const cuando = misa?.fecha ? cuantoFalta(misa.fecha, hoy) : null
  const cantos = misa
    ? misa.cantos.length === 1
      ? '1 canto'
      : `${misa.cantos.length} cantos`
    : null
  const accion = misa ? accionPrincipal(misa) : null

  return (
    <>
      <CabeceraEscenario sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-3 pb-10">
        {/* Buscar un canto, arriba de todo, también para el miembro (2026-12-25). */}
        <BuscadorHoy className="mt-0 mb-5" />

        {misa && accion ? (
          <>
            <p className="text-[12px] font-bold tracking-[0.18em] text-acento uppercase">
              {misa.fecha ? fechaLarga(misa.fecha) : 'Sin fecha'}
            </p>
            <h1 className="titulo-misa mt-1 text-balance">{misa.nombre}</h1>

            <p className="mt-2 text-[13px] text-texto-tenue">
              {[cuando, cantos].filter(Boolean).join(' · ')}
            </p>

            <div className="mt-3 border-y border-borde py-2.5">
              <Inscripcion misaId={misa.id} mia={miInscripcion} editable={abierta} simple />
            </div>

            {accion.tipo === 'empezar' ? (
              <Link
                href={accion.href}
                className="mt-3.5 flex min-h-[72px] w-full items-center gap-4 rounded-2xl bg-acento px-5 py-4 text-sobre-acento"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-black/15">
                  <IconoReproducir tamano={21} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[24px] leading-none font-extrabold tracking-[-0.02em]">
                    Empezar
                  </span>
                  <span className="mt-1.5 block truncate text-[13px] font-semibold opacity-80">
                    {accion.etiqueta}
                  </span>
                </span>
                <IconoSeguir tamano={24} className="shrink-0" />
              </Link>
            ) : (
              <p className="mt-4 max-w-prose text-sm text-texto-tenue">
                Esta celebración todavía no tiene cantos.
              </p>
            )}

            {misa.cantos.length > 0 && (
              <>
                <h2 className="mt-4 text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">
                  Los cantos
                </h2>
                <ol className="mt-1">
                  {misa.cantos.map((c, i) => (
                    <li key={c.id} className="border-b border-borde last:border-0">
                      <Link
                        href={`/misas/${misa.id}/${c.id}`}
                        className="tactil flex w-full items-center gap-3 py-3 text-left"
                      >
                        <span className="w-4 shrink-0 font-mono text-[14px] font-bold text-texto-tenue">
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
                            {c.momentoNombre}
                          </span>
                          <span className="block truncate text-[18px] leading-tight font-bold tracking-[-0.01em] text-texto">
                            {c.titulo}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[14px] font-semibold text-acorde">
                          {tonalidadDeLaFila(c.tonalidadOriginal, c.tonoDeMisa) ?? '—'}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </>
            )}

            {prefs.mostrarLecturas &&
              (lecturas.length > 0 ? (
                <Link
                  href={`/misas/${misa.id}`}
                  className="tactil mt-3 flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-borde-fuerte px-3.5 py-3 text-left"
                >
                  <IconoLista tamano={18} className="shrink-0 text-texto-tenue" />
                  <span className="flex-1 text-[13.5px] font-semibold text-texto">
                    Lecturas de la celebración
                  </span>
                  <span className="text-[12px] text-texto-tenue">{lecturas.length}</span>
                  <IconoSeguir tamano={16} className="shrink-0 text-texto-tenue" />
                </Link>
              ) : (
                <p className="mt-4 max-w-prose text-sm text-texto-tenue">
                  Esta celebración todavía no tiene lecturas.
                </p>
              ))}
          </>
        ) : (
          <>
            <h1 className="titulo-misa">Mi celebración</h1>
            <p className="mt-3 text-[15px] font-bold text-texto">No hay celebraciones por delante.</p>
            <p className="mt-1 max-w-prose text-texto-tenue prosa-equilibrada">
              Cuando el director agende la próxima, aparece acá.
            </p>
            <EnlaceFila href="/favoritas" icono={<IconoFavorito />} texto="Tus favoritas" />
          </>
        )}

        <TableroWidgets sesion={sesion} />
      </main>
    </>
  )
}

function EnlaceFila({
  href,
  icono,
  texto,
}: {
  href: string
  icono: ReactNode
  texto: string
}) {
  return (
    <Link
      href={href}
      className="tactil mt-3 flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-borde-fuerte px-3.5 py-3 text-left"
    >
      <span className="shrink-0 text-texto-tenue">{icono}</span>
      <span className="flex-1 text-[14px] font-semibold text-texto">{texto}</span>
      <IconoSeguir tamano={16} className="shrink-0 text-texto-tenue" />
    </Link>
  )
}
