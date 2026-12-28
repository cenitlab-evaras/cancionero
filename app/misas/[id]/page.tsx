import Link from 'next/link'
import FilaCantoMisa from './fila-canto-misa'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { obtenerMisa } from '@/lib/datos/misas'
import { inscritosDeMisa } from '@/lib/datos/inscripciones'
import { sugerenciasDeMisa } from '@/lib/datos/sugerencias'
import { rankear } from '@/lib/motores/sugerencia'
import { fichasDelCoro } from '@/lib/datos/ficha'
import { lecturasDeMisa } from '@/lib/datos/lecturas'
import { preferenciasDelPerfil, repertorioPorMomento } from '@/lib/datos/repertorio'
import { hoyISO, repertorioConHistorial } from '@/lib/datos/historial'
import { nivelDeComplejidad } from '@/lib/motores/complejidad'
import { tamanoDeLectura } from '@/lib/motores/tamano-letra'
import type { EstadoCanto } from '@/lib/motores/estado-canto'
import {
  contarInstrumento,
  contarVoces,
  nombreInstrumento,
  quienFalta,
  resumirCoro,
  sePuedeInscribir,
} from '@/lib/motores/inscripcion'
import { etiquetaDisponibilidad } from '@/lib/motores/ficha'
import { fechaLarga } from '@/lib/motores/fecha'
import { tonalidadDeLaFila } from '@/lib/motores/tono-en-la-misa'
import Cabecera from '@/app/componentes/cabecera'
import TituloSeccion from '@/app/componentes/titulo-seccion'
import Ayuda from '@/app/componentes/ayuda'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import {
  IconoComplejidad,
  IconoCoro,
  IconoEditar,
  IconoLista,
  IconoLugar,
  IconoReproducir,
  IconoVolver,
} from '@/app/componentes/iconos'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import BloqueLecturas from './lecturas/bloque'
import GuardarMisaSinConexion from '@/app/componentes/sin-conexion/guardar-misa'
import { esMisaParaGuardar } from '@/lib/motores/sin-conexion'
import { nombreDeTipo } from '@/lib/motores/celebraciones'
import { nombreDeCuerda } from '@/lib/motores/cuerdas'
import {
  agruparPorMomento,
  avataresDeAnotados,
  conMayuscula,
  nombreDeNivel,
  textoDeAporte,
  textoDeNivel,
  textoFichaQuienVa,
  type Avatar as DatoAvatar,
} from '@/lib/motores/detalle-celebracion'
import { tituloDe } from '@/lib/marca'
import AccionesCelebracion from './acciones-celebracion'
import MenuCelebracion from './menu-celebracion'
import Pestanas from './pestanas'
import Voy from './voy'
import Vacio from './vacio'
import { Ficha, FichaAgregarLugar, FichaQuienVa } from './fichas'
import { BOTON_CONTORNO, BOTON_PRIMARIO, ENLACE_TEXTO } from './botones'

export const metadata = { title: tituloDe('Celebración') }

/**
 * La misa, en el orden en que se canta.
 *
 * Es la antesala de la vista de ejecución: desde acá se entra al primer canto y
 * ya no se vuelve — de eso se encarga la navegación de `[filaId]`.
 *
 * Dirección C «Pestañas» (maqueta `.maqueta/celebracion`, elegida por el dueño
 * el 2026-12-25): encabezado corto con fichas rotuladas (adiós a los cinco
 * íconos mudos de `ContextoMisa`), «Editar» y «⋯» arriba, y Cantos · Lecturas
 * · Quién va en pestañas. En el teléfono «Empezar · N cantos» queda fijo
 * abajo, sobre la barra; en el escritorio va junto al título.
 */
export default async function MisaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const { id } = await params
  const misa = await obtenerMisa(id)

  // Cero filas por RLS no es un estado vacío: es falta de acceso (PRD §14).
  if (!misa) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
          <h1 className="titulo-pantalla leading-tight text-peligro">
            No tienes acceso a esta celebración
          </h1>
          <p className="mt-2 max-w-prose text-sm text-texto-tenue">
            Pertenece a un coro del que no eres parte, o ya no existe.
          </p>
          <Link
            href="/misas"
            className="mt-6 inline-block text-sm text-acento underline underline-offset-2"
          >
            Volver a las celebraciones
          </Link>
        </main>
      </>
    )
  }

  // Fase 3 Escenario (2026-12-18): el portón `facil` se retiró para TODOS — el
  // detalle de la misa muestra el contexto y los pedidos a cualquiera que la
  // pueda ver.
  const facil = false
  const puedeEditar = puede(sesion.sujeto, 'editar_misa')
  const puedeQuitar = puede(sesion.sujeto, 'quitar_canto_misa')
  const puedeVerQuienVa = puede(sesion.sujeto, 'ver_inscripciones')

  // H15. Las fichas solo salen para quien puede leerlas (H14: su dueño y el
  // director). Sin ellas, `resumirCoro` agrupa las voces bajo `null` y la
  // pantalla dice «3 cantan» en vez de desglosar por tesitura — que es la
  // decisión de privacidad de H14 sostenida, no una carencia de este hito.
  const [inscritos, fichas, pedidos, lecturas, preferencias, grupos, conHistorial] =
    await Promise.all([
      puedeVerQuienVa ? inscritosDeMisa(misa.id) : Promise.resolve([]),
      puede(sesion.sujeto, 'ver_ficha_del_coro') ? fichasDelCoro(misa.coroId) : Promise.resolve([]),
      // H17 · lo que el coro pidió PARA ESTA misa. Lo general vive en
      // /sugerencias: son dos preguntas distintas y no se suman.
      puede(sesion.sujeto, 'ver_sugerencias') && !facil
        ? sugerenciasDeMisa(misa.id)
        : Promise.resolve([]),
      // H30 · las lecturas y el tamaño de letra de la persona, para la puerta.
      // Las lecturas son un feature aditivo: un error de `misa_lectura` no debe
      // tumbar la misa, así que se degradan a «sin lecturas».
      lecturasDeMisa(misa.id).catch(() => []),
      preferenciasDelPerfil(),
      // H31 · el contexto de la misa: la complejidad se calcula al leer con el
      // estado de cada canto y las veces que ya sonó. Es el mismo patrón de
      // `app/page.tsx`; `repertorioPorMomento` aporta el estado y sobra el resto.
      repertorioPorMomento(misa.coroId),
      repertorioConHistorial(misa.coroId),
    ])
  const pedidosRankeados = rankear(pedidos)

  // El estado de cada canto de la misa y sus veces cantadas, como mapas por id:
  // una misa puede repetir el mismo canto en dos momentos.
  const estadoDe = new Map<string, EstadoCanto>()
  for (const grupo of grupos) {
    for (const canto of grupo.cantos) estadoDe.set(canto.id, canto.estado)
  }
  const vecesDe = new Map(conHistorial.map((c) => [c.id, c.historial.veces]))
  const nivel = nivelDeComplejidad(
    misa.cantos.map((c) => ({
      id: c.cantoId,
      estado: estadoDe.get(c.cantoId) ?? 'listo',
      veces: vecesDe.get(c.cantoId) ?? 0,
    }))
  )
  const contextoNivel = { ...nivel, total: new Set(misa.cantos.map((c) => c.cantoId)).size }
  // El coro que canta es el de la misa, no necesariamente el activo: la cookie
  // puede apuntar a otro y la misa se abre desde el calendario del suyo.
  const coroNombre =
    sesion.coros.find((c) => c.id === misa.coroId)?.nombre ??
    sesion.coroActivo?.nombre ??
    'Tu coro'

  const miInscripcion = inscritos.find((i) => i.perfilId === sesion.usuarioId) ?? null
  // Quién va a cantar y tocar se ve al inscribirse (el dueño, 2026-11-25): el
  // control «A cantar / A tocar» queda para todos, pero el resumen, los nombres
  // y «Faltan» son la consecuencia de anotarse, no algo que se mira antes de
  // decidir. El director ve la lista siempre.
  const verQuienesVan = puedeEditar || miInscripcion !== null
  const resumen = resumirCoro(inscritos, fichas)
  // `fichasDelCoro` lista a todo el coro, así que quien no la puede leer
  // tampoco puede saber quién falta: la lista queda vacía y no se dibuja.
  const faltan = quienFalta(fichas, inscritos, fichas)
  const hoy = hoyISO()
  const abierta = sePuedeInscribir(misa.fecha, hoy)
  // «Empezar la misa» es para la que viene. En una que ya pasó, la misma
  // acción primaria dice «Repasar»: invitar a «empezar» algo que ya ocurrió era
  // una promesa falsa. Una misa sin fecha (una lista) se puede empezar siempre.
  const yaPaso = !!misa.fecha && misa.fecha < hoy

  const tipo = nombreDeTipo(misa.tipoCelebracion)
  const fecha = misa.fecha ? conMayuscula(fechaLarga(misa.fecha)) : 'Sin fecha'
  const lugar = misa.lugar?.trim() || null
  const cuantosCantos =
    misa.cantos.length === 1 ? '1 canto' : `${misa.cantos.length} cantos`
  const empezar = misa.cantos.length > 0 ? `/misas/${misa.id}/${misa.cantos[0].id}` : null
  const verboEmpezar = yaPaso ? 'Repasar' : 'Empezar'

  // Los círculos de quién va: la cuerda sale de la ficha, que solo ven su
  // dueño y el director (H14); sin ella, el círculo va en neutro.
  const tesituraDe = new Map(fichas.map((f) => [f.perfilId, f.tesitura]))
  const { visibles: avataresFicha, resto: restoFicha } = avataresDeAnotados(inscritos, fichas, sesion.usuarioId, 3)
  const { visibles: avataresLista } = avataresDeAnotados(inscritos, fichas, sesion.usuarioId, inscritos.length)
  const avatarDe = new Map(avataresLista.map((a) => [a.perfilId, a]))
  const ordenQuienVa = avataresLista.map((a) => inscritos.find((i) => i.perfilId === a.perfilId)!)
  const desglose = [
    ...resumen.voces.map((v) => contarVoces(v.tesitura, v.cuantos)),
    ...resumen.instrumentos.map((i) => contarInstrumento(i.instrumento, i.cuantos)),
    ...(resumen.asisten > 0
      ? [resumen.asisten === 1 ? '1 va sin especificar' : `${resumen.asisten} van sin especificar`]
      : []),
  ]

  const momentos = agruparPorMomento(misa.cantos.map((c) => ({ ...c, momento: c.momentoNombre })))

  // ── Las tres pestañas ──────────────────────────────────────────────────
  const panelCantos =
    misa.cantos.length === 0 ? (
      <Vacio
        icono={<IconoLista tamano={22} />}
        titulo="Todavía no tiene cantos"
        accion={
          puedeEditar && (
            <Link href={`/misas/${misa.id}/editar`} className={BOTON_CONTORNO}>
              <IconoEditar tamano={16} />
              Editar la celebración
            </Link>
          )
        }
      >
        {puedeEditar ? 'Asígnale un canto por momento.' : 'Cuando tu director la arme, aparecen aquí.'}
      </Vacio>
    ) : (
      <>
        {/* Agrupados bajo el subtítulo de su momento, como el programa impreso.
            Sin columna de momento a la izquierda: esa columna es la del número
            del cancionero en el resto de la app (DESIGN.md). En el escritorio,
            dos columnas que se leen de arriba abajo. */}
        <div className="lg:columns-2 lg:gap-x-12">
          {momentos.map((g, n) => (
            <section key={`${g.momento}-${n}`} className="break-inside-avoid pt-3" aria-label={g.momento}>
              <h3 className="text-[0.8125rem] font-bold text-texto-tenue">{g.momento}</h3>
              <ol className="mt-1 divide-y divide-borde border-t border-borde">
                {g.cantos.map((c) => (
                  // El director la desliza a la izquierda para quitarla.
                  <FilaCantoMisa
                    key={c.id}
                    misaId={misa.id}
                    filaId={c.id}
                    titulo={c.titulo}
                    tono={tonalidadDeLaFila(c.tonalidadOriginal, c.tonoDeMisa)}
                    enEnsayo={estadoDe.get(c.cantoId) === 'en_ensayo'}
                    puedeQuitar={puedeQuitar}
                  />
                ))}
              </ol>
            </section>
          ))}
        </div>
        {misa.cantos.length === 1 && puedeEditar && (
          <p className="mt-3 text-sm text-texto-tenue">
            Falta asignar los demás momentos.{' '}
            <Link href={`/misas/${misa.id}/editar`} className={ENLACE_TEXTO}>
              Editar la celebración
            </Link>
          </p>
        )}

        {/* H17 · Lo que el coro pidió para este domingo, al pie de los cantos:
            habla de qué cantar. Solo aparece si alguien pidió algo. */}
        {!facil && pedidosRankeados.length > 0 && (
          <section className="mt-8 border-t border-borde pt-5">
            <TituloSeccion>Pedidos para esta celebración</TituloSeccion>
            <ul className="mt-2 divide-y divide-borde border-t border-borde">
              {pedidosRankeados.map((f) => (
                <li key={`${f.cantoId}·${f.momentoId}`} className="flex items-start gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <Link
                      href={`/repertorio/${f.cantoId}?desde=misas`}
                      className="block truncate text-base hover:underline"
                    >
                      {f.titulo}
                    </Link>
                    <span className="block text-sm text-texto-tenue">{f.momentoNombre}</span>
                    <span className="block text-sm text-texto-tenue">
                      Lo {f.quienes.length === 1 ? 'pide' : 'piden'} {f.quienes.join(', ')}
                    </span>
                    {/* H30 · El «por qué» de cada pedido, con quien lo dejó. */}
                    {f.notas.length > 0 && (
                      <ul className="mt-1 space-y-0.5">
                        {f.notas.map((n, i) => (
                          <li key={i} className="text-sm text-texto-tenue">
                            «{n.texto}»{n.nombre ? ` — ${n.nombre}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </span>
                  {/* El contador no es un acorde: va en tenue y con su unidad. */}
                  <span className="shrink-0 text-sm text-texto-tenue">
                    {f.cuantas} {f.cuantas === 1 ? 'pedido' : 'pedidos'}
                  </span>
                </li>
              ))}
            </ul>
            {puedeEditar && (
              <p className="mt-2 text-sm text-texto-tenue">
                Pedir no es asignar: los metes tú desde «Armar la celebración».
              </p>
            )}
          </section>
        )}
      </>
    )

  const panelLecturas = (
    <BloqueLecturas
      partes={lecturas}
      tamanoLetra={tamanoDeLectura(sesion.nivel, preferencias.tamanoLetra, preferencias.tamanoElegido)}
      titulo={misa.nombre}
    />
  )

  const pasado = !miInscripcion
    ? 'Esta celebración ya pasó.'
    : miInscripcion.aporte === 'vocal'
      ? 'Fuiste a esta celebración a cantar.'
      : miInscripcion.aporte === 'instrumental'
        ? `Fuiste a esta celebración con ${nombreInstrumento(miInscripcion.instrumento).toLowerCase()}.`
        : 'Fuiste a esta celebración.'

  const panelQuienVa = (
    <>
      {abierta ? (
        <Voy misaId={misa.id} mia={miInscripcion} />
      ) : (
        <p className="mt-3 text-sm text-texto-tenue">{pasado}</p>
      )}

      {!verQuienesVan ? (
        // Sin anotarse no se revela la lista, pero se dice por qué: un bloque
        // que no está sin explicación parece una falla (§14).
        abierta && <p className="mt-4 text-sm text-texto-tenue">Anótate para ver quiénes van.</p>
      ) : resumen.total === 0 ? (
        <Vacio icono={<IconoCoro tamano={22} />} titulo={abierta ? 'Nadie anotado todavía' : 'Nadie se anotó'}>
          {abierta
            ? 'Cuando alguien se anote, aparece aquí con su voz o su instrumento.'
            : 'Nadie se anotó a esta celebración.'}
        </Vacio>
      ) : (
        <>
          <p className="mt-4 text-sm text-texto-tenue">{desglose.join(' · ')}</p>
          <ul className="mt-2 divide-y divide-borde border-t border-borde">
            {ordenQuienVa.map((i) => {
              const a = avatarDe.get(i.perfilId)!
              return (
                <li key={i.perfilId} className="flex min-h-12 items-center gap-3 py-1.5">
                  <CirculoPersona avatar={a} />
                  <span className="min-w-0 flex-1 truncate">
                    {i.perfilId === sesion.usuarioId ? `${a.nombre} (tú)` : a.nombre}
                  </span>
                  <span className="shrink-0 text-sm text-texto-tenue">
                    {textoDeAporte(i, tesituraDe.get(i.perfilId) ?? null)}
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {/* La disponibilidad del perfil (H14) solo habla de quien TODAVÍA no
          habló: en cuanto alguien se anota sale de acá, y su predicción deja de
          mostrarse. Es la tensión de §18-11, cerrada: manda la inscripción. */}
      {verQuienesVan && faltan.length > 0 && (
        <div className="mt-6">
          <TituloSeccion
            detalle={String(faltan.length)}
            detalleHablado={faltan.length === 1 ? '1 persona' : `${faltan.length} personas`}
          >
            {faltan.length === 1 ? 'Falta del coro' : 'Faltan del coro'}
          </TituloSeccion>
          <ul className="mt-2 divide-y divide-borde border-t border-borde">
            {faltan.map((f) => (
              <li key={f.perfilId} className="flex min-h-11 items-center gap-3 py-1.5">
                <span className="min-w-0 flex-1 truncate text-texto-tenue">{f.nombre}</span>
                {f.disponibilidad && (
                  <span className="shrink-0 text-sm text-texto-tenue">
                    {etiquetaDisponibilidad(f.disponibilidad)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )

  const pestanas = [
    { valor: 'cantos' as const, texto: 'Cantos', cuenta: misa.cantos.length, panel: panelCantos },
    { valor: 'lecturas' as const, texto: 'Lecturas', cuenta: lecturas.length, panel: panelLecturas },
    // La cuenta de quién va no se adelanta a quien todavía no puede verla.
    ...(puedeVerQuienVa
      ? [{ valor: 'quien' as const, texto: 'Quién va', cuenta: verQuienesVan ? resumen.total : null, panel: panelQuienVa }]
      : []),
  ]

  const describir = (a: DatoAvatar) =>
    a.cuerda ? `${a.nombre}, ${nombreDeCuerda(a.cuerda).toLowerCase()}` : a.nombre

  return (
    <>
      <Cabecera sesion={sesion} acciones={<Ayuda />} />

      <AccionesCelebracion
        misaId={misa.id}
        fecha={misa.fecha}
        lugar={misa.lugar}
        lecturas={lecturas}
        puedeEditar={puedeEditar}
        yaPaso={yaPaso}
      >
        <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-6 lg:max-w-[820px] lg:pb-12">
          {/* Volver a la izquierda; «Editar» y «⋯» del director, arriba a la
              derecha y compactos: no compiten con «Empezar». */}
          <div className="flex items-center gap-2 pt-2">
            <div className="-ml-3 mr-auto">
              <EnlaceIcono href="/misas" etiqueta="Volver a las celebraciones">
                <IconoVolver />
              </EnlaceIcono>
            </div>
            {empezar && (
              <Link
                href={empezar}
                title={verboEmpezar}
                aria-label={verboEmpezar}
                className={cn(BOTON_PRIMARIO, 'hidden size-10 shrink-0 px-0 lg:inline-flex')}
              >
                <IconoReproducir tamano={18} />
              </Link>
            )}
            {puedeEditar && (
              <>
                <Link href={`/misas/${misa.id}/editar`} className={BOTON_CONTORNO}>
                  <IconoEditar tamano={16} />
                  Editar
                </Link>
                <MenuCelebracion lugar={misa.lugar} partesDeLecturas={lecturas.length} yaPaso={yaPaso} />
              </>
            )}
          </div>

          {/* 2026-12-27 · El dueño: «muy lleno de info». El título arriba y
              UNA línea tenue con todo lo demás, sin cajitas: fecha, lugar,
              complejidad, quién va y si está guardada sin señal. El tipo solo
              se dice cuando no es una misa; el coro ya está en la cabecera.
              En el escritorio, «Empezar» es un ícono junto a «Editar». */}
          <div className="mt-1">
            <h1 className="font-titulo text-2xl leading-[1.1] font-extrabold tracking-[-0.02em] text-balance lg:text-[1.75rem]">
              {misa.nombre}
            </h1>
          </div>

          <ul
            className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.8125rem] text-texto-tenue"
            aria-label="Detalles"
          >
            {tipo !== 'Misa' && <li className="font-semibold text-texto">{tipo}</li>}
            <li>{fecha}</li>
            {/* El coro solo cuando no es el activo: la misa puede abrirse desde
                el calendario de otro coro de la persona. */}
            {misa.coroId !== sesion.coroActivo?.id && (
              <li>
                <span className="sr-only">Canta: </span>
                {coroNombre}
              </li>
            )}
            {lugar ? (
              <Ficha icono={<IconoLugar tamano={14} />}>
                <span className="sr-only">Lugar: </span>
                {lugar}
              </Ficha>
            ) : (
              <FichaAgregarLugar />
            )}
            <Ficha icono={<IconoComplejidad nivel={nivel.nivel} tamano={14} />} titulo={textoDeNivel(contextoNivel)}>
              Complejidad {nombreDeNivel(nivel.nivel).toLowerCase()}
              <span className="sr-only">: {textoDeNivel(contextoNivel)}</span>
            </Ficha>
            {puedeVerQuienVa && verQuienesVan && (
              <FichaQuienVa
                etiqueta={`${textoFichaQuienVa(resumen.total)}${avataresFicha.length ? `: ${avataresFicha.map(describir).join('; ')}${restoFicha ? ` y ${restoFicha} más` : ''}` : ''}. Ver quién va`}
              >
                {avataresFicha.length === 0 && <IconoCoro tamano={14} />}
                {avataresFicha.length > 0 && (
                  <span aria-hidden className="-ml-1 flex -space-x-1">
                    {avataresFicha.map((a) => (
                      <span
                        key={a.perfilId}
                        className="size-4 rounded-full bg-superficie-alta shadow-[inset_0_0_0_2px_var(--voz),0_0_0_1.5px_var(--color-fondo)]"
                        style={{ '--voz': a.cuerda ? `var(--color-${a.cuerda})` : 'var(--color-borde-fuerte)' } as React.CSSProperties}
                      />
                    ))}
                  </span>
                )}
                {textoFichaQuienVa(resumen.total)}
              </FichaQuienVa>
            )}
            {/* Piloto (P17): la celebración de hoy o la que viene queda
                guardada en el teléfono para leerla sin señal. */}
            {misa.cantos.length > 0 && esMisaParaGuardar(misa.fecha, hoy) && (
              <li>
                <GuardarMisaSinConexion misaId={misa.id} className="text-[0.8125rem]" />
              </li>
            )}
          </ul>

          <div id="pestanas-celebracion" className="scroll-mt-16">
            <Pestanas pestanas={pestanas} />
          </div>

          {/* Teléfono: «Empezar · N cantos» fijo abajo, sobre la barra de
              navegación y al alcance del pulgar. Va al final del flujo, así que
              al llegar al pie no tapa nada. En el escritorio va junto al título. */}
          {empezar && (
            <div className="sticky bottom-[var(--alto-barra-nav)] z-[var(--z-barra)] -mx-4 mt-6 bg-linear-to-t from-fondo from-70% to-transparent px-4 pt-4 pb-3 lg:hidden">
              <Link href={empezar} className={cn(BOTON_PRIMARIO, 'h-11 w-full text-[0.9375rem]')}>
                <IconoReproducir tamano={16} />
                {verboEmpezar} · {cuantosCantos}
              </Link>
            </div>
          )}
        </main>
      </AccionesCelebracion>
    </>
  )
}

/** Un círculo con las iniciales y el color de la cuerda (o neutro). */
function CirculoPersona({ avatar }: { avatar: DatoAvatar }) {
  return (
    <Avatar
      className="size-8 after:hidden"
      style={{ '--voz': avatar.cuerda ? `var(--color-${avatar.cuerda})` : 'var(--color-borde-fuerte)' } as React.CSSProperties}
    >
      <AvatarFallback className="bg-superficie-alta text-xs font-bold text-texto shadow-[inset_0_0_0_2px_var(--voz)]">
        {avatar.iniciales}
      </AvatarFallback>
    </Avatar>
  )
}
