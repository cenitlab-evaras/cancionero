import Link from 'next/link'
import type { SesionCantoral } from '@/lib/sesion'
import { misasDelCoro, obtenerMisa } from '@/lib/datos/misas'
import { inscritosDeMisa, misasDondeVoy } from '@/lib/datos/inscripciones'
import { lecturasDeMisa } from '@/lib/datos/lecturas'
import { preferenciasDelPerfil } from '@/lib/datos/repertorio'
import { hoyISO } from '@/lib/datos/historial'
import { elegirMisaDeMiembro } from '@/lib/motores/agenda'
import { sePuedeInscribir } from '@/lib/motores/inscripcion'
import { cuantoFalta, fechaLarga } from '@/lib/motores/fecha'
import { tamanoDeLectura } from '@/lib/motores/tamano-letra'
import Cabecera from '@/app/componentes/cabecera'
import TarjetaTarea from '@/app/componentes/tarjeta-tarea'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'
import {
  IconoBuscar,
  IconoLista,
  IconoRepertorio,
  IconoReproducir,
  IconoSeguir,
} from '@/app/componentes/iconos'
import Inscripcion from './misas/[id]/inscripcion'
import BloqueLecturas from './misas/[id]/lecturas/bloque'

/**
 * «Mi misa» — la portada del nivel Fácil (2026-11-25).
 *
 * No es otra app: es la misma ruta `/`, con la misa a la que la persona va
 * —no siempre la próxima del coro—, el control Voy / No voy, la lectura y,
 * si lo prendió, las lecturas que el director ya guardó. El catálogo, los
 * filtros y las herramientas del director no se promocionan acá.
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

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-10">
        <h1 className="text-[2.125rem] leading-[1.05] font-bold tracking-[-0.02em]">
          Mi misa
        </h1>

        {misa ? (
          <>
            <p className="mt-1 text-base text-texto-tenue">
              {misa.fecha ? fechaLarga(misa.fecha) : 'Sin fecha'}
              {cuando ? ` · ${cuando}` : ''}
              {cantos ? ` · ${cantos}` : ''}
            </p>

            <h2 className="titulo-libro mt-4 text-[1.5rem] leading-tight text-balance">
              {misa.nombre}
            </h2>

            <div className="mt-3">
              <Inscripcion misaId={misa.id} mia={miInscripcion} editable={abierta} simple />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {misa.cantos.length > 0 && (
                <Link
                  href={`/misas/${misa.id}/${misa.cantos[0].id}`}
                  className={clasesBotonIcono('lleno', 'px-3 text-sm')}
                >
                  <IconoReproducir tamano={18} />
                  Empezar
                </Link>
              )}
              <Link
                href={`/misas/${misa.id}`}
                className={clasesBotonIcono('borde', 'px-3 text-sm')}
              >
                <IconoLista tamano={18} />
                La misa
              </Link>
            </div>

            {misa.cantos.length === 0 ? (
              <p className="mt-6 max-w-prose text-sm text-texto-tenue">
                Esta misa todavía no tiene cantos.
              </p>
            ) : (
              <ol className="mt-6 divide-y divide-borde border-t border-borde">
                {misa.cantos.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/misas/${misa.id}/${c.id}`}
                      className="tactil -mx-2 flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 hover:bg-superficie"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base">{c.titulo}</span>
                        <span className="block text-sm text-texto-tenue">{c.momentoNombre}</span>
                      </span>
                      <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
                    </Link>
                  </li>
                ))}
              </ol>
            )}

            <EnlaceFavoritas />

            {prefs.mostrarLecturas &&
              (lecturas.length > 0 ? (
                <BloqueLecturas
                  misaId={misa.id}
                  fecha={misa.fecha}
                  partes={lecturas}
                  esDirector={false}
                  tamanoLetra={tamanoDeLectura(
                    sesion.nivel,
                    prefs.tamanoLetra,
                    prefs.tamanoElegido
                  )}
                  titulo={misa.nombre}
                />
              ) : (
                <p className="mt-6 max-w-prose text-sm text-texto-tenue">
                  Esta misa todavía no tiene lecturas.
                </p>
              ))}

          </>
        ) : (
          <section className="pt-6">
            <h2 className="text-[1.75rem] leading-tight font-bold tracking-[-0.02em] text-balance">
              No hay misas por delante
            </h2>
            <p className="mt-2 max-w-prose text-texto-tenue prosa-equilibrada">
              Cuando el director agende la próxima, aparece acá.
            </p>
            {sesion.nivel === 'facil' && <EnlaceBuscar />}
            <EnlaceFavoritas />
          </section>
        )}

        {/* La pregunta de la tarea se ofrece haya o no misa: el primer ingreso
            sin celebración también tiene que poder elegir cómo lee. */}
        {coro?.rolLocal === 'miembro' && <TarjetaTarea guardado={prefs.nivelGuardado} />}
      </main>
    </>
  )
}

/**
 * «Buscar un canto» se ofrece en el vacío de Mi misa del nivel Fácil
 * (2026-12-05): sin misa, la portada no tendría otra tarea que ofrecer. Con
 * misa, la barra ya trae «Buscar».
 */
function EnlaceBuscar() {
  return (
    <Link
      href="/buscar"
      className="tactil -mx-2 mt-4 flex min-h-14 items-center gap-3 rounded-lg border-t border-borde px-2 py-2 hover:bg-superficie"
    >
      <span className="text-texto-tenue">
        <IconoBuscar />
      </span>
      <span className="min-w-0 flex-1 text-base">Buscar un canto</span>
      <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
    </Link>
  )
}

/**
 * «Tus favoritas» se ofrece con misa y sin misa: las favoritas no dependen de
 * la próxima celebración, y esconder la puerta en el estado vacío dejaba la
 * función sin acceso desde la portada (2026-11-26).
 */
function EnlaceFavoritas() {
  return (
    <Link
      href="/favoritas"
      className="tactil -mx-2 mt-4 flex min-h-14 items-center gap-3 rounded-lg border-t border-borde px-2 py-2 hover:bg-superficie"
    >
      <span className="text-texto-tenue">
        <IconoRepertorio />
      </span>
      <span className="min-w-0 flex-1 text-base">Tus favoritas</span>
      <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
    </Link>
  )
}
