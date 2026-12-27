import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { mostrarSeleccionMultiple } from '@/lib/motores/repertorio-vista'
import { hrefDeVista, type VistaRepertorio } from '@/lib/motores/cabecera-repertorio'
import { BOTON_CONTORNO, ENLACE_TEXTO } from '@/app/misas/[id]/botones'
import { preferenciasDelPerfil, repertorioPorMomento } from '@/lib/datos/repertorio'
import { gestosEfectivos } from '@/lib/motores/gestos-repertorio'
import { permisosDeGesto } from '@/lib/permisos-gesto'
import { cantosConPartitura } from '@/lib/datos/partitura'
import { repertorioConHistorial } from '@/lib/datos/historial'
import { idsFavoritos } from '@/lib/datos/favoritos'
import { contarEnEnsayo, etiquetaEstado } from '@/lib/motores/estado-canto'
import Cabecera from '@/app/componentes/cabecera'
import TituloSeccion from '@/app/componentes/titulo-seccion'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'
import { claveDeTitulo, repetidas } from '@/lib/motores/catalogo'
import Buscador from './buscador'
import Atajos from './atajos'
import FilaCanto, { type DatosFila } from './fila-canto'
import { ProveedorSeleccion } from './seleccion'
import GestosDeLista from './gestos-lista'
import VistaTodas from './vista-todas'
import { tituloDe } from '@/lib/marca'
import { cn } from '@/lib/utils'

export const metadata = { title: tituloDe('Canciones') }

/**
 * El repertorio del coro, ordenado como el cancionero (rediseño 2026-10-17), y
 * desde el 2026-11-19 la ÚNICA pantalla de Canciones: acá viven las dos vistas
 * con el conmutador «Por momento / Todas».
 *
 * Es destino de primer nivel —se llega por la barra de abajo—, así que no
 * lleva flecha de volver. Y es SOLO el repertorio: Historial, Sugerencias y
 * los archivados, que antes colgaban del pie de esta lista de 4 700 px, ahora
 * viven en «Más», donde se encuentran sin tener que recorrerla entera.
 */

/**
 * «Por momento · Todas» (rediseño 2026-12-27): pestañas de línea como las de
 * la celebración (`app/misas/[id]/pestanas.tsx`), no un segmento relleno de
 * ámbar. Son ENLACES, no `Tabs` de base-ui: cada vista es otra consulta en el
 * servidor y sin JS tienen que seguir funcionando. Conservan la búsqueda.
 */
const PESTANA =
  'relative inline-flex h-10 items-center px-3 text-sm transition-colors first:pl-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento'
const PESTANA_ACTIVA =
  "font-bold text-texto after:absolute after:inset-x-3 after:bottom-[-1px] after:h-[3px] after:rounded-full after:bg-texto after:content-[''] first:after:left-0"
const PESTANA_INACTIVA = 'font-medium text-texto-tenue hover:text-texto'

function PestanasVista({ vista, q }: { vista: VistaRepertorio; q: string }) {
  const pestanas: { valor: VistaRepertorio; texto: string }[] = [
    { valor: 'momentos', texto: 'Por momento' },
    { valor: 'todas', texto: 'Todas' },
  ]
  return (
    <nav aria-label="Cómo ver las canciones" className="flex min-w-0">
      {pestanas.map((p) => (
        <Link
          key={p.valor}
          href={hrefDeVista(p.valor, q)}
          aria-current={vista === p.valor ? 'page' : undefined}
          className={`${PESTANA} ${vista === p.valor ? PESTANA_ACTIVA : PESTANA_INACTIVA}`}
        >
          {p.texto}
        </Link>
      ))}
    </nav>
  )
}

export default async function RepertorioPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string
    vista?: string
    momento?: string
    celebracion?: string
    estado?: string
    partitura?: string
    repetidas?: string
    solistas?: string
    pagina?: string
    seleccion?: string
    mas?: string
  }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  // Vacío legítimo, NO falta de acceso: el usuario está aprobado pero todavía
  // no lo agregaron a ningún coro (PRD §14).
  if (!sesion.coroActivo) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
          <h1 className="titulo-pantalla leading-tight">
            Todavía no perteneces a ningún coro
          </h1>
          <p className="mt-2 max-w-prose text-texto-tenue">
            {sesion.sujeto.rol === 'admin'
              ? 'Como administrador puedes ver los coros de la instalación, pero para leer un repertorio tienes que ser miembro de uno. Puedes asignarte desde la pantalla de miembros del coro.'
              : 'Pídele a tu director que te agregue. Cuando lo haga, acá vas a ver su repertorio.'}
          </p>
        </main>
      </>
    )
  }

  const sp = await searchParams
  const q = sp.q ?? ''
  const vista = sp.vista === 'todas' ? 'todas' : undefined

  const puedeEditar = puede(sesion.sujeto, 'editar_canto')
  // El modo de selección múltiple vive en la URL: así las casillas —y su isla
  // de cliente por fila— solo existen cuando se piden (2026-11-20).
  const modoSeleccion = vista !== 'todas' && puedeEditar && sp.seleccion === '1'
  function hrefConSeleccion(activa: boolean) {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(sp)) {
      if (v && k !== 'seleccion') p.set(k, v)
    }
    if (activa) p.set('seleccion', '1')
    const qs = p.toString()
    return qs ? `/repertorio?${qs}` : '/repertorio'
  }
  // Los gestos de la fila (2026-11-20; configurables por persona desde el
  // 2026-12-27): cada uno con los suyos, resueltos por el motor según lo que
  // guardó y lo que su rol permite. Cada acción vuelve a comprobar su
  // capacidad en el servidor y la RLS decide al escribir.
  const prefs = await preferenciasDelPerfil()
  const gestosDeFila = gestosEfectivos(
    { derecha: prefs.gestoDerecha, izquierda: prefs.gestoIzquierda },
    permisosDeGesto(sesion.sujeto)
  )
  let grupos: Awaited<ReturnType<typeof repertorioPorMomento>> = []
  let conPartitura: Map<string, { solistas: boolean }> = new Map()
  let conHistorial: Awaited<ReturnType<typeof repertorioConHistorial>> = []
  let favoritas = new Set<string>()
  if (vista !== 'todas') {
    ;[grupos, conPartitura, conHistorial, favoritas] = await Promise.all([
      repertorioPorMomento(sesion.coroActivo.id, q),
      // H23 · qué cantos se pueden ensayar: sin esto, «Ensayar» solo se
      // descubría entrando canto por canto.
      puede(sesion.sujeto, 'ensayar_canto')
        ? cantosConPartitura()
        : Promise.resolve(new Map<string, { solistas: boolean }>()),
      // La regleta del dueño (2026-11-20): cuántas veces se cantó cada uno.
      repertorioConHistorial(sesion.coroActivo.id),
      // El corazón de la fila (2026-12-27): las favoritas de quien mira.
      idsFavoritos().catch(() => new Set<string>()),
    ])
    // Alfabético, sin arrastre (el dueño, 2026-11-20): el orden que dejó el
    // director deja de mandar en la lista. Se compara sin tildes ni mayúsculas.
    grupos = grupos.map((g) => ({
      ...g,
      cantos: [...g.cantos].sort((a, b) =>
        claveDeTitulo(a.titulo).localeCompare(claveDeTitulo(b.titulo))
      ),
    }))
  }
  // Cantos distintos, no filas: una canción en tres momentos sale tres
  // veces en la lista y antes se contaba tres veces (2026-10-17).
  const distintos = [...new Map(grupos.flatMap((g) => g.cantos).map((c) => [c.id, c])).values()]
  const total = distintos.length
  // La misma canción cargada dos veces (de dos cancioneros): se marca.
  const veces = repetidas(distintos)
  // Se calcula al leer, nunca se guarda (innegociable 4). El motor cuenta por
  // id: un canto asignado a tres momentos aparece tres veces en `grupos`.
  const enEnsayo = contarEnEnsayo(grupos.flatMap((g) => g.cantos))
  // La intensidad se mide contra la más cantada del coro, no del momento: la
  // regleta responde «cuánto suena esto respecto de todo lo demás».
  const cantadas = new Map(conHistorial.map((c) => [c.id, c.historial.veces]))
  const maxCantadas = Math.max(1, ...cantadas.values())
  // Lo que dibuja cada fila, una vez por canción.
  const filas: Record<string, DatosFila> = Object.fromEntries(
    distintos.map((c) => {
      const cantada = cantadas.get(c.id) ?? 0
      return [
        c.id,
        {
          id: c.id,
          titulo: c.titulo,
          // H10 · La marca solo aparece cuando dice algo: `listo` es el caso
          // normal y etiquetar cada fila no informaría nada.
          enEnsayo: Boolean(etiquetaEstado(c.estado)),
          favorita: favoritas.has(c.id),
          repetida: veces.get(c.id) ?? null,
          partitura: conPartitura.get(c.id) ?? null,
          veces: cantada,
          intensidad: Math.round((100 * cantada) / maxCantadas),
          autor: c.autor,
          tono: c.tonalidadOriginal,
        },
      ] as const
    })
  )
  const momentos = grupos.map((g) => ({ codigo: g.codigo, nombre: g.nombre, cantos: g.cantos.map((c) => c.id) }))

  // Tramos de la lista (2026-11-20, pedido del dueño: la primera carga pesaba
  // 75 KB y ~529 filas): cada momento muestra 6 y «Ver el resto» expande esa
  // sección desde la URL. Lo expandido se recuerda en `mas=` para que volver
  // atrás —o compartir el enlace— conserve lo que se abrió. El tramo bajó de
  // 100 a 6 en el rediseño de lectura (2026-11-23): la pared de filas de
  // entrada era el problema, no solo el peso.
  const TRAMO = 6
  const expandidos = new Set(
    (sp.mas ?? '')
      .split(',')
      .map((c) => c.trim())
      .filter((c) => momentos.some((m) => m.codigo === c))
  )
  // 2026-12-25 · El ← de la lectura vuelve a ESTA lista (con lo expandido y
  // la búsqueda), parado en la fila tocada: cada fila suma su ancla.
  const listaDeVuelta = (() => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(sp)) if (v && k !== 'seleccion') p.set(k, v)
    const qs = p.toString()
    return qs ? `/repertorio?${qs}` : '/repertorio'
  })()
  function hrefConMas(codigo: string) {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(sp)) {
      if (v && k !== 'mas') p.set(k, v)
    }
    p.set('mas', [...expandidos, codigo].join(','))
    return `/repertorio?${p.toString()}#momento-${codigo}`
  }

  return (
    <>
      {/* Sin «Buscar un canto» de la cabecera: acá está la lupa del repertorio. */}
      <Cabecera sesion={sesion} buscador={false} />

      <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-16">
        {/* La `key` remonta el proveedor al entrar o salir del modo: la
            selección no sobrevive a un cambio de modo ni de vista. */}
        <ProveedorSeleccion key={modoSeleccion ? 'seleccion' : 'normal'} habilitado={modoSeleccion}>
        {/* La cabecera de Canciones (rediseño 2026-12-27; el dueño: «no está
            bien resuelto»). Tres capas, cada una con un trabajo y de menos a
            más fina: el buscador, que manda; las pestañas de vista con
            «Seleccionar» (acción del director, 36 px) al extremo; y, solo en
            «Por momento», las fichas que saltan a cada momento. Nada en ámbar:
            el único de la pantalla es la pestaña Cantar de la barra de abajo.
            `data-cabecera-repertorio` es lo que mide la fila de momentos para
            saber dónde termina este bloque. */}
        <div
          data-cabecera-repertorio
          className="sticky top-0 z-(--z-barra) -mx-4 -mt-3 bg-fondo px-4 pt-2"
        >
          {/* Sin título grande (feedback del dueño, 2026-12-24): la pestaña
              Cantar de abajo ya dice dónde estás; queda para lectores de
              pantalla. */}
          <h1 className="sr-only">Canciones</h1>
          <Buscador valorInicial={q} vista={vista} filtros={sp} className="" />
          <div className="mt-1 flex items-center justify-between gap-2 border-b border-borde">
            <PestanasVista vista={vista === 'todas' ? 'todas' : 'momentos'} q={q} />
            {mostrarSeleccionMultiple(puedeEditar, vista) && (
              <Link
                href={hrefConSeleccion(!modoSeleccion)}
                aria-current={modoSeleccion ? 'page' : undefined}
                className={cn(BOTON_CONTORNO, 'shrink-0', modoSeleccion && 'bg-superficie-alta dark:bg-superficie-alta')}
              >
                {modoSeleccion ? 'Cancelar' : 'Seleccionar'}
              </Link>
            )}
          </div>
          {vista !== 'todas' && <Atajos momentos={momentos} />}
        </div>

        {vista === 'todas' ? (
          <GestosDeLista>
            <VistaTodas sesion={sesion} parametros={sp} gestos={gestosDeFila} />
          </GestosDeLista>
        ) : (
          <>
            {total === 0 && q !== '' && (
              <div className="py-10">
                <p className="text-texto-tenue">Ningún canto coincide con «{q}».</p>
                <Link href="/repertorio" className={clasesBotonIcono('borde', 'mt-4 px-4')}>
                  Limpiar la búsqueda
                </Link>
              </div>
            )}

            {/* Un estado vacío explica por qué está vacío (PRD §14). */}
            {total === 0 && q === '' && (
              <div className="py-10">
                <p>Este coro todavía no tiene canciones.</p>
                <p className="mt-2 max-w-prose text-texto-tenue">
                  {puede(sesion.sujeto, 'cargar_canto')
                    ? 'Como administrador puedes cargar el primero.'
                    : 'Cuando el administrador cargue cantos, vas a verlos acá.'}
                </p>
                {puede(sesion.sujeto, 'cargar_canto') && (
                  <Link href="/repertorio/nuevo" className={clasesBotonIcono('lleno', 'mt-5 px-5')}>
                    Cargar el primer canto
                  </Link>
                )}
              </div>
            )}

            {/* La estructura es la del cancionero: momentos litúrgicos y cantos
                en orden alfabético (2026-11-20: se fue el arrastre). Sin
                tarjetas — las filas continuas dejan que el ojo recorra la lista
                sin tropezar con un marco por canto.
                El `id` y el `scroll-mt` son el destino de los chips: el título
                aterriza bajo el bloque pegajoso (cabecera 56 px + buscador +
                pestañas + fichas), no escondido detrás. */}
            <GestosDeLista>
            {momentos.map((m) => {
              const mostrados = expandidos.has(m.codigo) ? m.cantos : m.cantos.slice(0, TRAMO)
              const restantes = m.cantos.length - mostrados.length
              return (
              <section
                key={m.codigo}
                id={`momento-${m.codigo}`}
                className="scroll-mt-40 pt-5"
              >
                {/* El título de sección único de la app (sin mayúsculas
                    espaciadas, que a 13 px y en tenue se leían lento). Sin
                    contador: al lado de los números de canto se lee como uno más,
                    y la cuenta total ya está al pie. */}
                <TituloSeccion>{m.nombre}</TituloSeccion>
                <ul className="mt-1">
                  {mostrados.map((id) => (
                    <FilaCanto
                      key={id}
                      canto={filas[id]}
                      volverA={{ lista: listaDeVuelta, ancla: `fila-${m.codigo}-${id}` }}
                      gestos={gestosDeFila}
                      seleccionable={modoSeleccion}
                    />
                  ))}
                </ul>
                {restantes > 0 && (
                  <Link
                    href={hrefConMas(m.codigo)}
                    className={`${ENLACE_TEXTO} mt-2`}
                  >
                    Ver el resto ({restantes})
                  </Link>
                )}
              </section>
              )
            })}
            </GestosDeLista>

            {/* Solo la cuenta. Los enlaces a historial, sugerencias y archivados
                que vivían en este pie se mudaron a «Más» (2026-10-17): al final de
                una lista de 86 cantos no los encontraba nadie, y en «Más» cada uno
                tiene su fila de 44 px. Queda el resumen de H10, que no es un
                enlace sino parte de la cuenta; la de ensayo es de cantos
                distintos, no de filas, porque el listado repite un canto en cada
                momento. */}
            {total > 0 && (
              <p className="pt-8 text-sm text-texto-tenue text-balance">
                {total} {total === 1 ? 'canto' : 'cantos'} en {sesion.coroActivo.nombre}
                {enEnsayo > 0 && `, ${enEnsayo} en ensayo`}
              </p>
            )}
          </>
        )}
        </ProveedorSeleccion>
      </main>
    </>
  )
}
