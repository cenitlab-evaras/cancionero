import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { misasDelCoro, type MisaDeLista } from '@/lib/datos/misas'
import { hoyISO } from '@/lib/datos/historial'
import { agendaDeLaLista } from '@/lib/motores/agenda'
import { cuantoFalta, partesDeFecha } from '@/lib/motores/fecha'
import Cabecera from '@/app/componentes/cabecera'
import { IconoAgregar, IconoSeguir } from '@/app/componentes/iconos'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Celebraciones') }

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const

/** «Diciembre 2026» para el encabezado de mes de las próximas. */
function nombreMes(iso: string): string {
  const [anio, mes] = iso.split('-')
  const nombre = MESES[Number(mes) - 1] ?? ''
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${anio}`
}

/**
 * Misas — Fase 3 Escenario (2026-12-18).
 *
 * El calendario del mes se reemplazó por la lista por estado: Próximas (por
 * mes), Sin fecha y Ya celebradas. Cada fila lleva el bloque de fecha, el
 * «En N días» y la píldora de estado; los datos y los `href` son los mismos.
 */
export default async function MisasPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const puedeEditar = puede(sesion.sujeto, 'editar_misa')

  // Vacío legítimo, NO falta de acceso: el usuario está aprobado pero todavía
  // no lo agregaron a ningún coro (PRD §14).
  if (!sesion.coroActivo) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-5 pt-3 pb-10">
          <h1 className="titulo-pantalla leading-tight">Celebraciones</h1>
          <p className="mt-2 text-sm text-texto-tenue">
            Todavía no perteneces a ningún coro. Pídele a tu director que te agregue.
          </p>
        </main>
      </>
    )
  }

  const hoy = hoyISO()
  const misas = await misasDelCoro(sesion.coroActivo.id)
  const agenda = agendaDeLaLista(misas, hoy)

  // Próximas agrupadas por mes, en orden ascendente (la más cercana primero).
  const porMes: { mes: string; misas: MisaDeLista[] }[] = []
  for (const misa of agenda.proximas) {
    if (!misa.fecha) continue
    const clave = misa.fecha.slice(0, 7)
    const ultimo = porMes.at(-1)
    if (ultimo && ultimo.mes === clave) ultimo.misas.push(misa)
    else porMes.push({ mes: clave, misas: [misa] })
  }

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-3 pb-10">
        <div className="flex items-center justify-between gap-3">
          <h1 className="titulo-pantalla leading-tight">Celebraciones</h1>
          {puedeEditar && (
            <Link
              href="/misas/nueva"
              className="tactil inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-acento px-3.5 text-sm font-bold text-sobre-acento transition-colors hover:brightness-110"
            >
              <IconoAgregar tamano={16} />
              Nueva
            </Link>
          )}
        </div>

        {agenda.proximas.length === 0 && agenda.sinFecha.length === 0 && agenda.pasadas.length === 0 && (
          <p className="mt-6 max-w-prose text-sm text-texto-tenue">
            {puedeEditar
              ? 'Todavía no hay celebraciones. Agenda la primera con «Nueva».'
              : 'Todavía no hay celebraciones en el coro.'}
          </p>
        )}

        {porMes.map((grupo) => (
          <section key={grupo.mes} className="pt-7">
            <h2 className="flex items-baseline justify-between gap-3 text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
              {nombreMes(grupo.mes)}
              <span className="font-cifrado text-[12px] font-normal normal-case tracking-normal">
                {grupo.misas.length === 1 ? '1 celebración' : `${grupo.misas.length} celebraciones`}
              </span>
            </h2>
            <div className="mt-1">
              {grupo.misas.map((misa) => (
                <FilaProxima key={misa.id} misa={misa} hoy={hoy} />
              ))}
            </div>
          </section>
        ))}

        {agenda.sinFecha.length > 0 && (
          <section className="pt-7">
            <h2 className="text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
              Sin fecha
            </h2>
            <div className="mt-1">
              {agenda.sinFecha.map((misa) => (
                <Link
                  key={misa.id}
                  href={`/misas/${misa.id}`}
                  className="tactil flex w-full items-center gap-3 border-b border-borde py-3 text-left last:border-b-0"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] leading-tight font-bold tracking-[-0.01em] text-texto">
                      {misa.nombre}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-texto-tenue">
                      {misa.cantidadCantos === 1
                        ? '1 canto'
                        : `${misa.cantidadCantos} cantos`}{' '}
                      · para repasar
                    </span>
                  </span>
                  <Pill>Sin fecha</Pill>
                  <IconoSeguir tamano={20} className="shrink-0 text-texto-tenue" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {agenda.pasadas.length > 0 && (
          <section className="pt-7">
            <h2 className="flex items-baseline justify-between gap-3 text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
              Ya celebradas
              <span className="font-cifrado text-[12px] font-normal normal-case tracking-normal">
                {agenda.pasadas.length}
              </span>
            </h2>
            <div className="mt-1">
              {agenda.pasadas.map((misa) => {
                const fecha = misa.fecha ? partesDeFecha(misa.fecha) : null
                return (
                  <Link
                    key={misa.id}
                    href={`/misas/${misa.id}`}
                    className="tactil flex w-full items-center gap-3 border-b border-borde py-3 text-left last:border-b-0"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[17px] leading-tight font-bold tracking-[-0.01em] text-texto">
                        {misa.nombre}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-texto-tenue">
                        {fecha
                          ? `${fecha.dia} ${fecha.mes} · ${
                              misa.cantidadCantos === 1
                                ? '1 canto'
                                : `${misa.cantidadCantos} cantos`
                            }`
                          : misa.cantidadCantos === 1
                            ? '1 canto'
                            : `${misa.cantidadCantos} cantos`}
                      </span>
                    </span>
                    <IconoSeguir tamano={20} className="shrink-0 text-texto-tenue" />
                  </Link>
                )
              })}
            </div>
          </section>
        )}
      </main>
    </>
  )
}

function FilaProxima({ misa, hoy }: { misa: MisaDeLista; hoy: string }) {
  const fecha = misa.fecha ? partesDeFecha(misa.fecha) : null
  const cuando = misa.fecha ? cuantoFalta(misa.fecha, hoy) : null
  const detalle = [
    misa.lugar,
    misa.cantidadCantos === 1 ? '1 canto' : `${misa.cantidadCantos} cantos`,
    misa.anotados === 1 ? '1 anotado' : `${misa.anotados} anotados`,
  ].filter(Boolean)

  return (
    <Link
      href={`/misas/${misa.id}`}
      className="tactil flex w-full items-center gap-3.5 border-b border-borde py-3.5 text-left last:border-b-0"
    >
      <span className="w-11 shrink-0 text-center">
        <span className="titulo-libro block text-[26px] leading-none">
          {fecha?.dia ?? '—'}
        </span>
        <span className="block text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
          {fecha?.mes ?? 'sin'}
        </span>
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          {cuando && <span className="text-[12px] font-bold text-acento">{cuando}</span>}
          {misa.fecha !== null &&
            (misa.cantidadCantos === 0 ? (
              <Pill color="falta">Sin cantos</Pill>
            ) : (
              <Pill color="lista">Lista</Pill>
            ))}
        </span>
        <span className="mt-0.5 block truncate text-[19px] leading-tight font-bold tracking-[-0.02em] text-texto">
          {misa.nombre}
        </span>
        {detalle.length > 0 && (
          <span className="mt-0.5 block text-[13px] text-texto-tenue">{detalle.join(' · ')}</span>
        )}
      </span>

      <IconoSeguir tamano={22} className="shrink-0 text-texto-tenue" />
    </Link>
  )
}

function Pill({
  children,
  color = 'suave',
}: {
  children: React.ReactNode
  color?: 'lista' | 'falta' | 'suave'
}) {
  const clases = {
    lista: 'bg-exito/15 text-exito',
    falta: 'bg-peligro/15 text-peligro',
    suave: 'bg-superficie-alta text-texto-tenue',
  }[color]
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[12px] font-bold ${clases}`}>
      {children}
    </span>
  )
}
