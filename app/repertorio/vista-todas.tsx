import Link from 'next/link'
import { puede } from '@/lib/permisos'
import type { SesionCantoral } from '@/lib/sesion'
import { catalogoDelCoro } from '@/lib/datos/repertorio'
import { catalogoDeCelebraciones } from '@/lib/datos/celebraciones'
import { cantosConPartitura } from '@/lib/datos/partitura'
import { idsFavoritos } from '@/lib/datos/favoritos'
import { claveDeTitulo, filtrarCatalogo, repetidas } from '@/lib/motores/catalogo'
import { esEstadoValido } from '@/lib/motores/estado-canto'
import {
  MarcaPartitura,
  MarcaRepetida,
  MarcaSolistas,
} from '@/app/componentes/marcas'
import { IconoDesplegar } from '@/app/componentes/iconos'
import MarcoGestos, { CorazonFila, type GestosDeFila } from './marco-gestos'
import Filtros from '@/app/canciones/filtros'
import { BOTON_CONTORNO, ENLACE_TEXTO } from '@/app/misas/[id]/botones'
import { cn } from '@/lib/utils'

export type ParametrosDeVista = {
  q?: string
  momento?: string
  celebracion?: string
  estado?: string
  partitura?: string
  repetidas?: string
  solistas?: string
  pagina?: string
}

/** Filas por página del catálogo (P2-3): 529 filas de una vez eran ~7 600
 *  nodos. La lista completa sigue viva en «Por momento», donde se ordena. */
const POR_PAGINA = 50

/**
 * «Todas» (pedido del dueño, 2026-10-17; unificada con el repertorio el
 * 2026-11-19): todas las canciones del coro, una vez cada una, para saber
 * cuántas hay. En el repertorio una canción sale en cada momento donde está;
 * acá va una por fila con sus momentos al lado, las que entraron dos veces
 * marcadas como «Repetida», y filtros como en una tabla.
 *
 * La dibuja `app/repertorio/page.tsx` cuando `?vista=todas`, así que NO lleva
 * Cabecera ni `<main>`: el h1 («Todas las canciones») y el buscador compartido
 * viven en el bloque pegajoso de la página, y acá el contenido arranca con la
 * cuenta. Desde el 2026-12-27 lleva los mismos gestos de fila que «Por momento».
 * Se pagina de a 50 (`?pagina=N`): 529 filas en un tirón eran ~7 600 nodos, y
 * esta vista se recorre buscando, no de punta a punta.
 * Desde el 2026-11-20 es una LISTA (no una tabla) con los filtros plegados y
 * sin leyenda de íconos: el dueño la pidió «mucho más simple».
 */
export default async function VistaTodas({
  sesion,
  parametros,
  gestos,
}: {
  sesion: SesionCantoral
  parametros: ParametrosDeVista
  /** 2026-12-27 · Los gestos de la persona (y la presión larga = favorita). */
  gestos: GestosDeFila
}) {
  const coro = sesion.coroActivo
  if (!coro) return null

  const sp = parametros
  const partituras = puede(sesion.sujeto, 'ensayar_canto') ? await cantosConPartitura() : new Map()
  const [{ canciones, momentos }, celebraciones, favoritas] = await Promise.all([
    catalogoDelCoro(coro.id, partituras),
    // Aditivo: si el catálogo de celebraciones falla, el filtro no sale.
    catalogoDeCelebraciones().catch(() => []),
    // El corazón de la fila (2026-12-27).
    idsFavoritos().catch(() => new Set<string>()),
  ])
  const veces = repetidas(canciones)
  const nombreMomento = new Map(momentos.map((m) => [m.codigo, m.nombre]))

  const valores = {
    q: sp.q ?? '',
    momento: sp.momento && nombreMomento.has(sp.momento) ? sp.momento : '',
    celebracion: sp.celebracion && celebraciones.some((c) => c.codigo === sp.celebracion) ? sp.celebracion : '',
    estado: esEstadoValido(sp.estado) && sp.estado !== 'archivado' ? sp.estado : '',
    partitura: sp.partitura === 'con' || sp.partitura === 'sin' ? sp.partitura : '',
    repetidas: sp.repetidas === '1',
    solistas: sp.solistas === '1',
  }
  const visibles = filtrarCatalogo(
    canciones,
    {
      texto: valores.q,
      momento: valores.momento || undefined,
      celebracion: valores.celebracion || undefined,
      estado: valores.estado ? (valores.estado as 'listo' | 'en_ensayo') : undefined,
      partitura: (valores.partitura || undefined) as 'con' | 'sin' | undefined,
      soloRepetidas: valores.repetidas,
      soloConSolistas: valores.solistas,
    },
    veces
  )
  const filtrando = visibles.length !== canciones.length
  // Cuántos filtros están puestos: el número que se ve en «Filtros» plegado.
  const filtrosActivos = [
    valores.momento,
    valores.celebracion,
    valores.estado,
    valores.partitura,
    valores.repetidas,
    valores.solistas,
  ].filter(Boolean).length
  const cuantasRepetidas = new Set(
    canciones.filter((c) => veces.has(c.id)).map((c) => claveDeTitulo(c.titulo))
  ).size

  // P2-3 · La página se valida contra lo que quedó después de filtrar: un
  // enlace viejo (?pagina=9) con un filtro nuevo cae en la última que existe.
  const totalPaginas = Math.max(1, Math.ceil(visibles.length / POR_PAGINA))
  const pedida = Number.parseInt(sp.pagina ?? '', 10)
  const pagina = Number.isFinite(pedida) ? Math.min(Math.max(pedida, 1), totalPaginas) : 1
  const enPagina = visibles.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)

  /** El enlace de una página, con los filtros que están puestos. */
  function enlaceDePagina(n: number) {
    const p = new URLSearchParams({ vista: 'todas' })
    if (valores.q.trim()) p.set('q', valores.q.trim())
    if (valores.momento) p.set('momento', valores.momento)
    if (valores.celebracion) p.set('celebracion', valores.celebracion)
    if (valores.estado) p.set('estado', valores.estado)
    if (valores.partitura) p.set('partitura', valores.partitura)
    if (valores.repetidas) p.set('repetidas', '1')
    if (valores.solistas) p.set('solistas', '1')
    if (n > 1) p.set('pagina', String(n))
    return `/repertorio?${p.toString()}`
  }

  return (
    <>
      {/* La cuenta y «Filtros» en una sola línea (rediseño de la cabecera,
          2026-12-27): antes eran tres —cuenta, una caja de filtros a todo el
          ancho y «Una fila por canción.»—. Al abrirse, los filtros bajan a
          ocupar todo el ancho y el botón queda a la derecha. */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-sm text-texto-tenue">
          <span className="font-semibold text-texto tabular-nums">{canciones.length}</span>{' '}
          {canciones.length === 1 ? 'canción' : 'canciones'}
          {cuantasRepetidas > 0 && (
            <>
              {', '}
              <span className="font-semibold text-texto tabular-nums">{cuantasRepetidas}</span>{' '}
              {cuantasRepetidas === 1 ? 'entró más de una vez' : 'entraron más de una vez'}
            </>
          )}
        </p>
        {/* Filtros plegados (el dueño, 2026-11-20: «simplificado, está
            pésimo»). El contador va neutro, como el de las pestañas de la
            celebración: el ámbar de la pantalla es de la barra de abajo. */}
        <details className="group open:w-full">
          <summary className={cn(BOTON_CONTORNO, 'ml-auto flex w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden')}>
            Filtros
            {filtrosActivos > 0 && (
              <span className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-superficie-alta px-1.5 text-xs font-medium text-texto-tenue tabular-nums">
                <span aria-hidden>{filtrosActivos}</span>
                <span className="sr-only">{`, ${filtrosActivos} puestos`}</span>
              </span>
            )}
            <IconoDesplegar
              tamano={16}
              className="shrink-0 text-texto-tenue transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <div className="mt-2 rounded-xl border border-borde bg-superficie p-3">
            <Filtros valores={valores} momentos={momentos} celebraciones={celebraciones} />
          </div>
        </details>
      </div>

      {filtrando && (
        <p role="status" className="mt-2 text-sm text-texto-tenue">
          {`${visibles.length} de ${canciones.length}`}
        </p>
      )}

      {visibles.length === 0 ? (
        <p className="mt-4 text-base text-texto-tenue">
          Ninguna canción con estos filtros.{' '}
          <Link href="/repertorio?vista=todas" className={ENLACE_TEXTO}>
            Quitar los filtros
          </Link>
        </p>
      ) : (
        <ul className="mt-2 border-t border-borde">
          {enPagina.map((c) => {
            const n = veces.get(c.id)
            const susMomentos = c.momentos.map((m) => nombreMomento.get(m) ?? m).join(', ')
            return (
              <li key={c.id} id={`fila-todas-${c.id}`} className="scroll-mt-56 border-b border-borde/70 last:border-b-0">
                {/* El mismo marco de gestos que «Por momento» (2026-12-27):
                    deslizar con lo elegido en Perfil y mantener = favorita. */}
                <MarcoGestos
                  canto={{ id: c.id, titulo: c.titulo, favorita: favoritas.has(c.id), enEnsayo: c.estado === 'en_ensayo' }}
                  gestos={gestos}
                  className="pl-2"
                >
                  <Link
                    href={`/repertorio/${c.id}?desde=repertorio&volver=${encodeURIComponent(`${enlaceDePagina(pagina)}#fila-todas-${c.id}`)}`}
                    className="tactil -mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-superficie"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate">{c.titulo}</span>
                        <CorazonFila visible={favoritas.has(c.id)} />
                        {c.conPartitura && <MarcaPartitura className="shrink-0 text-texto-tenue" />}
                        {c.conSolistas && <MarcaSolistas className="shrink-0 text-texto-tenue" />}
                        {n && <MarcaRepetida veces={n} className="shrink-0 text-peligro" />}
                      </span>
                      {susMomentos && (
                        <span className="mt-0.5 block truncate text-sm text-texto-tenue">{susMomentos}</span>
                      )}
                    </span>
                  </Link>
                </MarcoGestos>
              </li>
            )
          })}
        </ul>
      )}

      {/* El paginador. Anterior/Siguiente conservan filtros y búsqueda; el
          «1» se omite de la URL para que la primera página sea la limpia. */}
      {totalPaginas > 1 && (
        <nav
          aria-label="Páginas de las canciones"
          className="mt-4 flex items-center justify-between gap-3 border-t border-borde pt-2"
        >
          {pagina > 1 ? (
            <Link
              href={enlaceDePagina(pagina - 1)}
              className={ENLACE_TEXTO}
            >
              Anterior
            </Link>
          ) : (
            <span aria-hidden className="px-2 text-sm text-texto-tenue opacity-40">
              Anterior
            </span>
          )}
          <span className="text-sm text-texto-tenue tabular-nums">
            Página {pagina} de {totalPaginas}
          </span>
          {pagina < totalPaginas ? (
            <Link
              href={enlaceDePagina(pagina + 1)}
              className={ENLACE_TEXTO}
            >
              Siguiente
            </Link>
          ) : (
            <span aria-hidden className="px-2 text-sm text-texto-tenue opacity-40">
              Siguiente
            </span>
          )}
        </nav>
      )}
    </>
  )
}
