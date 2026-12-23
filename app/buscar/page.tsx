import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { favoritosDelCoro } from '@/lib/datos/favoritos'
import { buscarCantos, repertorioPorMomento } from '@/lib/datos/repertorio'
import { coincideBusqueda } from '@/lib/motores/busqueda'
import { gruposEnOrdenLiturgico } from '@/lib/motores/momentos'
import CabeceraEscenario from '@/app/componentes/cabecera-escenario'
import { IconoBuscar, IconoSeguir } from '@/app/componentes/iconos'
import BotonFavorito from '@/app/favoritas/boton-favorito'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Buscar') }

type Filtro = 'todas' | 'guardadas' | 'momento'

const FILTROS: { id: Filtro; texto: string }[] = [
  { id: 'todas', texto: 'Todas' },
  { id: 'guardadas', texto: 'Guardadas' },
  { id: 'momento', texto: 'Por momento' },
]

type Fila = {
  id: string
  titulo: string
  momento: string | null
  momentoOrden: number
  tonalidad: string | null
  anclado: boolean
}

function primerValor(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor ?? '').trim()
}

function leerFiltro(valor: string | string[] | undefined): Filtro {
  const crudo = primerValor(valor)
  return crudo === 'guardadas' || crudo === 'momento' ? crudo : 'todas'
}

/**
 * «Buscar» (dirección Escenario, 2026-12-16): la pestaña del miembro para
 * encontrar cualquier canto. Filtra por URL (`?filtro=todas|guardadas|momento`)
 * y conserva `?q=` en los enlaces a la lectura (`desde=buscar`), así el ←
 * vuelve a la búsqueda.
 *
 * Reutiliza `buscarCantos` y `repertorioPorMomento` (el motor sin tildes ni
 * mayúsculas del repertorio). «Por momento» ordena por el orden litúrgico de
 * la misa; un término que nombra un momento (p. ej. «comunión») trae sus cantos.
 */
export default async function BuscarPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; filtro?: string | string[] }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const params = await searchParams
  const q = primerValor(params.q)
  const filtro = leerFiltro(params.filtro)
  const coro = sesion.coroActivo

  if (!coro) {
    return (
      <>
        <CabeceraEscenario sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-5 pt-3 pb-10">
          <h1 className="titulo-pantalla">Buscar</h1>
          <p className="mt-2 max-w-prose text-texto-tenue">
            Necesitas pertenecer a un coro para buscar.
          </p>
        </main>
      </>
    )
  }

  const [ancladas, todos] = await Promise.all([
    favoritosDelCoro(coro.id),
    repertorioPorMomento(coro.id),
  ])
  const ancladasIds = new Set(ancladas.map((f) => f.id))
  const grupos = gruposEnOrdenLiturgico(todos)

  // Mapa id → momento/orden/tono para ordenar y agrupar resultados de texto.
  const infoPorId = new Map<
    string,
    { momento: string; momentoOrden: number; tonalidad: string | null }
  >()
  const filasDeGrupos: Fila[] = []
  for (const g of grupos) {
    for (const c of g.cantos) {
      infoPorId.set(c.id, {
        momento: g.nombre,
        momentoOrden: g.orden,
        tonalidad: c.tonalidadOriginal,
      })
      filasDeGrupos.push({
        id: c.id,
        titulo: c.titulo,
        momento: g.nombre,
        momentoOrden: g.orden,
        tonalidad: c.tonalidadOriginal,
        anclado: ancladasIds.has(c.id),
      })
    }
  }

  let visibles: Fila[] = []
  if (q) {
    const resultados = await buscarCantos(coro.id, q, 20)
    const vistos = new Set(resultados.map((r) => r.id))
    const filasTexto: Fila[] = resultados.map((r) => {
      const info = infoPorId.get(r.id)
      return {
        id: r.id,
        titulo: r.titulo,
        momento: info?.momento ?? null,
        momentoOrden: info?.momentoOrden ?? Number.MAX_SAFE_INTEGER,
        tonalidad: r.tonalidadOriginal ?? info?.tonalidad ?? null,
        anclado: ancladasIds.has(r.id),
      }
    })
    // Si lo escrito nombra un momento litúrgico, entran todos sus cantos.
    const porMomento = grupos
      .filter((g) => coincideBusqueda({ titulo: g.nombre }, q))
      .flatMap((g) => filasDeGrupos.filter((f) => f.momento === g.nombre))
      .filter((f) => !vistos.has(f.id))
    visibles = [...filasTexto, ...porMomento]
    if (filtro === 'guardadas') visibles = visibles.filter((f) => f.anclado)
    visibles = visibles.slice().sort((a, b) => a.momentoOrden - b.momentoOrden)
  } else {
    visibles = filtro === 'guardadas' ? filasDeGrupos.filter((f) => f.anclado) : filasDeGrupos
  }

  // Con texto: lista plana salvo «Por momento». Sin texto: agrupado por momento
  // salvo «Guardadas», que es una lista plana de lo guardado.
  const agrupar = q ? filtro === 'momento' : filtro !== 'guardadas'
  const bloques: { momento: string | null; filas: Fila[] }[] = []
  if (agrupar) {
    for (const f of visibles) {
      const ultimo = bloques[bloques.length - 1]
      if (ultimo && ultimo.momento === f.momento) ultimo.filas.push(f)
      else bloques.push({ momento: f.momento, filas: [f] })
    }
  } else {
    bloques.push({ momento: null, filas: visibles })
  }

  const tituloLista =
    filtro === 'guardadas' ? 'Guardadas' : filtro === 'momento' ? 'Por momento' : 'Todos los cantos'
  const hrefFiltro = (id: Filtro) =>
    `/buscar?filtro=${id}${q ? `&q=${encodeURIComponent(q)}` : ''}`

  return (
    <>
      <CabeceraEscenario sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-3 pb-10">
        <h1 className="titulo-pantalla">Buscar</h1>

        <form action="/buscar" role="search" className="relative mt-4">
          <IconoBuscar
            tamano={18}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-texto-tenue"
          />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Canto o momento"
            aria-label="Buscar canto o momento"
            enterKeyHint="search"
            autoComplete="off"
            className="h-12 w-full rounded-2xl border border-borde-fuerte bg-superficie pr-3 pl-10 text-[15px] font-medium text-texto outline-none placeholder:text-texto-tenue"
          />
          {filtro !== 'todas' && <input type="hidden" name="filtro" value={filtro} />}
          <button type="submit" className="sr-only">
            Buscar
          </button>
        </form>

        <div className="mt-3 grid grid-cols-3 rounded-full border border-borde-fuerte bg-superficie p-1">
          {FILTROS.map((f) => {
            const activo = filtro === f.id
            return (
              <Link
                key={f.id}
                href={hrefFiltro(f.id)}
                aria-current={activo ? 'page' : undefined}
                className={`tactil flex h-11 items-center justify-center rounded-full text-[12.5px] ${
                  activo
                    ? 'bg-acento font-bold text-sobre-acento'
                    : 'font-semibold text-texto-tenue hover:text-texto'
                }`}
              >
                {f.texto}
              </Link>
            )
          })}
        </div>

        <div className="mt-4 flex items-baseline justify-between">
          <h2 className="text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">
            {tituloLista}
          </h2>
          <span className="text-[12px] text-texto-tenue">
            {visibles.length === 1 ? '1 canto' : `${visibles.length} cantos`}
          </span>
        </div>

        {visibles.length === 0 ? (
          <Vacio consulta={q} filtro={filtro} />
        ) : (
          bloques.map((bloque) => (
            <section key={bloque.momento ?? 'todos'}>
              {bloque.momento && agrupar && (
                <h3 className="mt-2 text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
                  {bloque.momento}
                </h3>
              )}
              <ul className={bloque.momento ? '' : 'mt-1'}>
                {bloque.filas.map((f) => (
                  <FilaCanto key={f.id} fila={f} q={q} mostrarMomento={!agrupar} />
                ))}
              </ul>
            </section>
          ))
        )}
      </main>
    </>
  )
}

function FilaCanto({ fila, q, mostrarMomento }: { fila: Fila; q: string; mostrarMomento: boolean }) {
  const href = `/repertorio/${fila.id}?desde=buscar${q ? `&q=${encodeURIComponent(q)}` : ''}`
  return (
    <li className="border-b border-borde last:border-0">
      <div className="flex items-center gap-2">
        <Link href={href} className="tactil flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left">
          <span className="min-w-0 flex-1">
            {mostrarMomento && fila.momento && (
              <span className="block text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
                {fila.momento}
              </span>
            )}
            <span className="block truncate text-[16.5px] leading-tight font-bold tracking-[-0.01em] text-texto">
              {fila.titulo}
            </span>
          </span>
          <span className="shrink-0 font-mono text-[13.5px] font-semibold text-acorde">
            {fila.tonalidad ?? '—'}
          </span>
          <IconoSeguir tamano={16} className="shrink-0 text-texto-tenue" />
        </Link>
        <BotonFavorito cantoId={fila.id} anclado={fila.anclado} />
      </div>
    </li>
  )
}

function Vacio({ consulta, filtro }: { consulta: string; filtro: Filtro }) {
  const titulo = consulta
    ? `Sin resultados para «${consulta}»`
    : filtro === 'guardadas'
      ? 'Todavía no guardaste cantos'
      : 'No hay cantos'
  const cuerpo = consulta
    ? 'Prueba con el título del canto o con un momento: Entrada, Perdón, Comunión.'
    : filtro === 'guardadas'
      ? 'Toca el corazón de un canto para guardarlo y tenerlo a mano.'
      : 'Prueba con el título del canto o con un momento: Entrada, Perdón, Comunión.'

  return (
    <div className="mt-6 flex flex-col items-center border-y border-borde px-5 py-7 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-superficie text-texto-tenue">
        <IconoBuscar tamano={20} />
      </span>
      <p className="mt-3 text-[16px] font-bold text-texto">{titulo}</p>
      <p className="mt-1 text-[13px] leading-snug text-texto-tenue">{cuerpo}</p>
      <Link
        href="/buscar"
        className="tactil mt-4 inline-flex h-11 items-center rounded-full border border-borde-fuerte px-5 text-[13.5px] font-semibold text-texto"
      >
        Ver todos
      </Link>
    </div>
  )
}
