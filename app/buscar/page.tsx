import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { favoritosDelCoro } from '@/lib/datos/favoritos'
import { buscarCantos } from '@/lib/datos/repertorio'
import Cabecera from '@/app/componentes/cabecera'
import { IconoBuscar } from '@/app/componentes/iconos'
import BotonFavorito from '@/app/favoritas/boton-favorito'

export const metadata = { title: 'Buscar · Cantoral' }

/**
 * «Buscar un canto» (2026-12-05): el destino de primer nivel del miembro en
 * nivel Fácil, que no tiene el catálogo en la barra.
 *
 * Reutiliza `buscarCantos` —el mismo motor sin tildes ni mayúsculas del
 * repertorio— y vive en la URL (`?q=`), así que recargar o compartir el enlace
 * no pierde el término. No lleva flecha de volver: es una casa, no un desvío.
 * El resultado abre la lectura con `?desde=buscar` para que el ← regrese acá.
 */
export default async function BuscarPage({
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

  // Sin coro no hay repertorio donde buscar. Es un vacío legítimo, no una
  // falta de acceso (§14).
  if (!coro) {
    return (
      <>
        <Cabecera sesion={sesion} buscador={false} />
        <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
          <h1 className="titulo-pantalla leading-tight">Buscar un canto</h1>
          <p className="mt-2 max-w-prose text-texto-tenue">
            Necesitas pertenecer a un coro para buscar.
          </p>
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
      <Cabecera sesion={sesion} buscador={false} />

      <main className="mx-auto w-full max-w-2xl px-4 pt-4 pb-10">
        <h1 className="titulo-pantalla leading-tight">Buscar un canto</h1>

        <form action="/buscar" role="search" className="mt-4 flex gap-2">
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
                      href={`/repertorio/${c.id}?desde=buscar&q=${encodeURIComponent(q)}`}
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
      </main>
    </>
  )
}
