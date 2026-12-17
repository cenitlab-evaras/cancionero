import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { cabeceraEscenario } from '@/lib/motores/navegacion'
import { favoritosDelCoro } from '@/lib/datos/favoritos'
import { buscarCantos } from '@/lib/datos/repertorio'
import Cabecera from '@/app/componentes/cabecera'
import CabeceraEscenario from '@/app/componentes/cabecera-escenario'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoBuscar, IconoVolver } from '@/app/componentes/iconos'
import BotonFavorito from './boton-favorito'

export const metadata = { title: 'Tus favoritas · Cancionero' }

/**
 * «Tus favoritas» (2026-11-25): buscar en el repertorio del coro, guardar y
 * abrir la lectura. Se llega desde Mi misa y, desde 2026-12-02, también desde
 * «Más» en los dos modos.
 *
 * La búsqueda reutiliza `buscarCantos` (el mismo motor sin tildes ni
 * mayúsculas del repertorio) y vive en la URL (`?q=`), así que recargar o
 * compartir el enlace no pierde el término.
 */
export default async function FavoritasPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  // `q` puede llegar repetida (`?q=a&q=b`): nos quedamos con la primera.
  const qCrudo = (await searchParams).q
  const q = (Array.isArray(qCrudo) ? qCrudo[0] : qCrudo ?? '').trim()
  const coro = sesion.coroActivo

  // Sin coro no hay repertorio donde buscar ni favoritas que mostrar. Es un
  // vacío legítimo, no una falta de acceso (§14).
  if (!coro) {
    return (
      <>
        {cabeceraEscenario(sesion.sujeto, !!sesion.coroActivo) ? (
          <CabeceraEscenario sesion={sesion} />
        ) : (
          <Cabecera sesion={sesion} buscador={false} />
        )}
        <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
          <h1 className="titulo-pantalla leading-tight">Tus favoritas</h1>
          <p className="mt-2 max-w-prose text-texto-tenue">
            Necesitas pertenecer a un coro para guardar favoritas.
          </p>
          <Link href="/" className="mt-6 inline-block text-sm text-acento underline underline-offset-2">
            Volver a Mi misa
          </Link>
        </main>
      </>
    )
  }

  const [ancladas, resultados] = await Promise.all([
    favoritosDelCoro(coro.id),
    q ? buscarCantos(coro.id, q, 20) : Promise.resolve([]),
  ])
  const ancladasIds = new Set(ancladas.map((f) => f.id))

  return (
    <>
      {cabeceraEscenario(sesion.sujeto, !!sesion.coroActivo) ? (
          <CabeceraEscenario sesion={sesion} />
        ) : (
          <Cabecera sesion={sesion} buscador={false} />
        )}

      <main className="mx-auto w-full max-w-2xl px-4 pt-2 pb-10">
        <div className="-ml-3 pt-2">
          <EnlaceIcono href="/" etiqueta="Volver a Mi misa">
            <IconoVolver />
          </EnlaceIcono>
        </div>

        <h1 className="titulo-pantalla mt-1 leading-tight">Tus favoritas</h1>

        <form action="/favoritas" role="search" className="mt-4 flex gap-2">
          <label className="relative block min-w-0 flex-1">
            <span className="sr-only">Buscar un canto por título o autor</span>
            <IconoBuscar
              tamano={18}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-texto-tenue"
            />
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar un canto"
              enterKeyHint="search"
              autoComplete="off"
              className="h-11 w-full rounded-lg border border-borde-fuerte bg-superficie pr-3 pl-10 text-base transition-colors placeholder:text-texto-tenue hover:border-texto-tenue focus:border-acento"
            />
          </label>
          <button
            type="submit"
            className="tactil shrink-0 rounded-lg border border-borde-fuerte px-4 text-sm font-semibold text-texto hover:bg-superficie"
          >
            Buscar
          </button>
        </form>

        {q && (
          <section className="mt-8">
            <h2 className="text-[0.9375rem] font-bold text-texto">Resultados</h2>
            {resultados.length === 0 ? (
              <p className="mt-2 max-w-prose text-sm text-texto-tenue">
                Ningún canto con «{q}». Prueba con otra palabra o con el número del cancionero.
              </p>
            ) : (
              <ul className="mt-2 border-t border-borde">
                {resultados.map((c) => (
                  <li
                    key={c.id}
                    className="flex min-h-14 items-center gap-3 border-b border-borde/70 py-1.5"
                  >
                    <Link
                      href={`/repertorio/${c.id}?desde=favoritas&q=${encodeURIComponent(q)}`}
                      className="min-w-0 flex-1"
                    >
                      <span className="block truncate text-base">{c.titulo}</span>
                      {c.autor && (
                        <span className="block truncate text-sm text-texto-tenue">{c.autor}</span>
                      )}
                    </Link>
                    <BotonFavorito cantoId={c.id} anclado={ancladasIds.has(c.id)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="mt-8">
          <h2 className="text-[0.9375rem] font-bold text-texto">Guardadas</h2>
          {ancladas.length === 0 ? (
            <p className="mt-2 max-w-prose text-sm text-texto-tenue">
              Todavía no guardaste ningún canto. Busca uno y toca «Guardar» para tenerlo a un
              toque.
            </p>
          ) : (
            <ul className="mt-2 border-t border-borde">
              {ancladas.map((c) => (
                <li
                  key={c.id}
                  className="flex min-h-14 items-center gap-3 border-b border-borde/70 py-1.5"
                >
                  <Link href={`/repertorio/${c.id}?desde=favoritas`} className="min-w-0 flex-1">
                    <span className="block truncate text-base">{c.titulo}</span>
                    {c.autor && (
                      <span className="block truncate text-sm text-texto-tenue">{c.autor}</span>
                    )}
                  </Link>
                  <BotonFavorito cantoId={c.id} anclado />
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  )
}
