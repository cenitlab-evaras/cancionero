import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { partituraPublicada } from '@/lib/datos/partitura'
import { obtenerMisa } from '@/lib/datos/misas'
import { obtenerCanto, obtenerTransposicion, preferenciasDelPerfil } from '@/lib/datos/repertorio'
import { lecturasDeMisa } from '@/lib/datos/lecturas'
import { fechaLarga } from '@/lib/motores/fecha'
import { recorrido } from '@/lib/motores/misa'
import { tonalidadDeLaFila, tonoEnLaMisa } from '@/lib/motores/tono-en-la-misa'
import { tamanoDeLectura } from '@/lib/motores/tamano-letra'
import { textoContextoLectura, textoFuenteCanto } from '@/lib/motores/lectura-escenario'
import { transponer, transponerAcorde } from '@/lib/motores/transponer'
import { acordesDeCanto } from '@/lib/motores/acordes-de-canto'
import { buscarDigitacion } from '@/lib/motores/buscar-digitacion'
import { DIGITACIONES } from '@/lib/motores/digitaciones'
import Cabecera from '@/app/componentes/cabecera'
import { FilaEnviarComentario } from '@/app/componentes/feedback/disparador-feedback'
import Cifrado from '@/app/componentes/cifrado'
import DarTono from '@/app/componentes/dar-tono'
import Ayuda from '@/app/componentes/ayuda'
import { HojaPartes } from '@/app/componentes/hoja-tamano'
import { herramientasDelCanto, herramientasDeLectura } from '@/lib/datos/herramientas'
import { americanaALatina } from '@/lib/motores/notacion-latina'
import CartaAcorde from '@/app/componentes/carta-acorde'
import PantallaEncendida from '@/app/componentes/pantalla-encendida'
import { EnlaceIcono, clasesBotonIcono } from '@/app/componentes/boton-icono'
import ConmutadorTema from '@/app/componentes/conmutador-tema'
import BarraLecturaEscenario from '@/app/componentes/barra-lectura-escenario'
import { IconoVolver } from '@/app/componentes/iconos'
import Controles from '@/app/repertorio/[cantoId]/controles'
import Notacion from '@/app/repertorio/[cantoId]/notacion'
import {
  CascaronCarta,
  HojaDiagramas,
  ProveedorDiagramas,
  ZonaAcordes,
} from '@/app/repertorio/[cantoId]/diagramas'
import PuertaLecturas from './puerta-lecturas'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Celebración') }

/**
 * **Vista de ejecución** (H6): el canto que toca ahora, dentro de la misa.
 *
 * Es la misma lectura de H2–H5 —cifrado, transponer, tamaño, auto scroll,
 * diagramas— más saber en qué punto de la misa se está y pasar al siguiente
 * **sin volver al listado**.
 *
 * Rediseño del 2026-10-17, porque es LA pantalla de tocar:
 *   · Sin la cabecera global: tenía la navegación entera y «Salir» a un toque,
 *     en plena misa. Ahora es la misma barra de lectura que el canto suelto.
 *   · Respeta «solo letra» (H11). Antes no le pasaba la preferencia al cifrado
 *     y quien canta sin instrumento volvía a ver los acordes en la misa.
 *   · El tamaño de letra es el de la persona, así que no se pierde de un canto
 *     al siguiente.
 *   · La barra fija del pie es anterior · Aa · auto-scroll · siguiente: cuatro
 *     controles de 44 px al alcance del pulgar, sin scroll horizontal a 360.
 *   · Sin el halo: en la lectura y en la ejecución lo único cálido es el acorde.
 */
export default async function EjecucionPage({
  params,
}: {
  params: Promise<{ id: string; filaId: string }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const { id, filaId } = await params
  const misa = await obtenerMisa(id)

  if (!misa) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-4 py-10">
          <h1 className="text-lg font-bold text-peligro">No tienes acceso a esta celebración</h1>
          <p className="mt-2 max-w-prose text-texto-tenue">
            Pertenece a un coro del que no eres parte, o ya no existe.
          </p>
          <Link href="/misas" className={clasesBotonIcono('borde', 'mt-6 px-4')}>
            Volver a las celebraciones
          </Link>
        </main>
      </>
    )
  }

  const fila = misa.cantos.find((c) => c.id === filaId)
  if (!fila) redirect(`/misas/${id}`)

  const [canto, transposicionPersonal, perfil, partitura, lecturas] = await Promise.all([
    obtenerCanto(fila.cantoId),
    obtenerTransposicion(fila.cantoId),
    preferenciasDelPerfil(),
    // H23 · el enlace «Ensayar» solo si el canto tiene partitura publicada.
    puede(sesion.sujeto, 'ensayar_canto') ? partituraPublicada(fila.cantoId) : Promise.resolve(null),
    // H30 · las lecturas de la misa, para leerlas sin salir del canto. La RLS
    // decide qué filas salen; el lector no hace fetch. Un error de `misa_lectura`
    // no debe tumbar la ejecución: se degrada a «sin lecturas».
    lecturasDeMisa(misa.id).catch(() => []),
  ])
  if (!canto) redirect(`/misas/${id}`)

  // El cifrado no depende de ningún nivel: depende de la preferencia de la
  // persona. Fase 3 Escenario (2026-12-18): el portón `facil` se retiró para
  // TODOS — en la ejecución no hay niveles.
  const facil = false
  const mostrarAcordes = perfil.mostrarAcordes
  const tamanoLetra = tamanoDeLectura(sesion.nivel, perfil.tamanoLetra, perfil.tamanoElegido)
  // El título del lector suma la fecha para saber de qué misa son las lecturas
  // cuando se abren desde la ejecución, donde la cinta solo muestra el nombre.
  const tituloLecturas = misa.fecha
    ? `${misa.nombre} · ${fechaLarga(misa.fecha)}`
    : misa.nombre
  // H27 · En la misa manda el tono que fijó el director para ESTA fila; sin
  // fijar, el personal de cada uno, como antes.
  const tono = tonoEnLaMisa(fila.tonoDeMisa, transposicionPersonal)
  const transposicion = tono.semitonos
  const paso = recorrido(misa.cantos, filaId)

  const cifradoEnPantalla = transponer(canto.cifrado, transposicion)
  const tonalidadActual = canto.tonalidadOriginal
    ? transponerAcorde(canto.tonalidadOriginal, transposicion)
    : null

  // Sobre el cifrado YA transpuesto, igual que en la vista de lectura (§9). Con
  // los acordes apagados la lista queda vacía y la hoja de diagramas se calla.
  const acordes = mostrarAcordes ? acordesDeCanto(cifradoEnPantalla) : []
  const diagramas = acordes.map((nombre) => ({
    nombre,
    digitacion: buscarDigitacion(nombre, DIGITACIONES),
  }))

  // Las «Herramientas», igual que en la ficha del canto (2026-10-17). El tono
  // que se da es el de ESTA misa: el que fijó el director, si lo fijó.
  const herramientas = await herramientasDelCanto(sesion, perfil.herramientas, canto.id)
  // Fase 3 Escenario: sin portón por nivel; el marcado sigue siendo solo de
  // quien puede editar (`herramientasDelCanto` ya lo corta).
  const herramientasLectura = herramientasDeLectura(herramientas, 'alta')
  const nombrar = (acorde: string) =>
    herramientasLectura.latina ? americanaALatina(acorde) : acorde
  const tonoParaDar = tonalidadActual ?? acordesDeCanto(cifradoEnPantalla)[0] ?? null

  // Fase 2 Escenario (2026-12-16): la línea de contexto «N de M · Momento ·
  // Tono E» y la fuente al pie, ambas fuera de cualquier plegado.
  const contextoLectura = textoContextoLectura({
    posicion: paso.posicion,
    total: paso.total,
    momento: fila.momentoNombre,
    tono: tonalidadActual ? nombrar(tonalidadActual) : null,
  })
  const fuenteCanto = textoFuenteCanto({
    fuenteTitulo: canto.fuenteTitulo,
    fuenteNumero: canto.fuenteNumero,
    fuentePagina: canto.fuentePagina,
  })
  // El «Siguiente» de la barra: el próximo canto con su nombre, o «Terminar la
  // misa» en el último (mismo enlace a la misa).
  const siguiente = paso.siguiente
    ? {
        href: `/misas/${misa.id}/${paso.siguiente}`,
        titulo: misa.cantos.find((c) => c.id === paso.siguiente)?.titulo ?? null,
      }
    : { href: `/misas/${misa.id}`, titulo: null }

  return (
    <>
      <PantallaEncendida />
      <ProveedorDiagramas acordes={acordes}>
        {/* Contexto de un comentario (2026-12-22): canto, misa, tono y lectura. */}
        <main
          className="mx-auto w-full max-w-2xl flex-1 pb-20"
          data-feedback-titulo={canto.titulo}
          data-feedback-misa={tituloLecturas}
          data-feedback-tono={tonalidadActual ? nombrar(tonalidadActual) : undefined}
          data-feedback-letra={tamanoLetra}
          data-feedback-acordes={String(mostrarAcordes)}
        >
          {/* La barra de arriba del lector (H31): volver, el nombre de la celebración y
              tres íconos —lecturas, cantos y ayuda—. El interruptor de acordes
              y el «N de M» bajaron a la barra Escenario y a la línea de
              contexto. Todo lo tocable mide 44 px y el título trunca antes que
              desbordar: a 360 px no hay scroll horizontal. */}
          <div className="sticky top-0 z-(--z-cabecera) flex items-center gap-1 border-b border-borde bg-fondo py-1 pr-1 pl-1">
            <EnlaceIcono href={`/misas/${misa.id}`} etiqueta="Volver a la celebración">
              <IconoVolver />
            </EnlaceIcono>
            <div className="min-w-0 flex-1 px-1">
              <span className="block truncate text-sm text-texto-tenue">{misa.nombre}</span>
            </div>
            {/* La puerta de lecturas se reutiliza tal cual (abre el MISMO
                `Lector` de la celebración). En la barra va solo su libro, plano como
                los otros íconos; el nombre accesible sigue siendo «Lecturas». */}
            <PuertaLecturas
              apariencia="plano"
              partes={lecturas}
              titulo={tituloLecturas}
              tamanoLetra={tamanoLetra}
            />
            <HojaPartes
              misaId={misa.id}
              actualId={fila.id}
              cantos={misa.cantos.map((c) => ({
                id: c.id,
                titulo: c.titulo,
                momentoNombre: c.momentoNombre,
                tono: tonalidadDeLaFila(c.tonalidadOriginal, c.tonoDeMisa),
              }))}
            />
            <Ayuda />
          </div>

          <div className="px-4 pt-4">
            {/* Fase 2 Escenario: «N de M · Momento · Tono E» como eyebrow. */}
            {contextoLectura && <p className="text-xs text-texto-tenue">{contextoLectura}</p>}
            {/* El título manda solo: las lecturas subieron a la barra de arriba,
                con el mismo libro que tenía esta fila. */}
            <h1 className="titulo-libro mt-0.5 text-[1.5rem] leading-tight">{canto.titulo}</h1>
            {(canto.autor || canto.tonalidadOriginal || (herramientas.darTono && tonoParaDar)) && (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-texto-tenue">
                {[canto.autor, canto.tonalidadOriginal ? `original en ${nombrar(canto.tonalidadOriginal)}` : null]
                  .filter(Boolean)
                  .join(' · ')}
                {!facil && herramientas.darTono && tonoParaDar && (
                  <DarTono tonalidad={tonoParaDar} etiqueta={nombrar(tonoParaDar)} />
                )}
              </p>
            )}
            {/* H23 · Para repasar la cuerda antes de la celebración. Es un enlace y no
                una pestaña: acá se toca, y la celebración sigue siendo lo primero. */}
            {partitura && !facil && (
              <Link
                href={`/repertorio/${canto.id}/ensayar?misa=${id}&fila=${filaId}`}
                className="tactil mt-1 inline-flex items-center text-sm text-texto-tenue underline underline-offset-2 hover:text-texto"
              >
                Ensayar este canto
              </Link>
            )}
          </div>

          <div className="mt-5 px-4">
            <ZonaAcordes>
              <Cifrado
                cifrado={cifradoEnPantalla}
                tamano={tamanoLetra}
                mostrarAcordes={mostrarAcordes}
                herramientas={herramientasLectura}
                // En Fácil no hay hoja de diagramas: el acorde va como texto,
                // no como un botón sin efecto.
                tocables={!facil}
              />
            </ZonaAcordes>
          </div>

          {/* Fase 2 Escenario: la fuente del cancionero al pie, visible sin
              abrir nada (antes no se veía en la ejecución). */}
          {fuenteCanto && <p className="mt-4 px-4 text-xs text-texto-tenue">{fuenteCanto}</p>}

          {mostrarAcordes && acordes.length === 0 && (
            <p className="mt-6 px-4 text-sm text-texto-tenue">Este canto no tiene acordes escritos.</p>
          )}
        </main>

        <div className="relative sticky bottom-0 z-(--z-cabecera)">
          {/* Las láminas son de Media y Alta. En Fácil, aunque la tarea muestre
              el cifrado, la lectura es letra sola (2026-12-05). */}
          {!facil && acordes.length > 0 && (
            <HojaDiagramas>
              {diagramas.map((d, i) => (
                <CascaronCarta key={i} indice={i}>
                  <CartaAcorde nombre={nombrar(d.nombre)} digitacion={d.digitacion} />
                </CascaronCarta>
              ))}
            </HojaDiagramas>
          )}

          {/* Fase 2 Escenario: la barra inferior reemplaza a la vieja barra del lector (el
              «anterior» se alcanza con la HojaPartes de la barra de arriba).
              El panel conserva el auto-scroll y deja de dibujar Aa y tono, que
              ya están en la barra: no se duplican. */}
          <BarraLecturaEscenario
            cantoId={canto.id}
            coroId={sesion.coroActivo!.id}
            transposicion={transposicion}
            tonalidad={tonalidadActual ? nombrar(tonalidadActual) : null}
            mostrarTono={mostrarAcordes && !facil}
            misa={{
              misaId: misa.id,
              filaId: fila.id,
              fijado: tono.fijado,
              puedeFijar: puede(sesion.sujeto, 'asignar_cantos_misa'),
            }}
            tamanoLetra={tamanoLetra}
            mostrarAcordes={mostrarAcordes}
            siguiente={siguiente}
            principal={
              <Controles
                cantoId={canto.id}
                coroId={sesion.coroActivo!.id}
                transposicion={transposicion}
                tamanoLetra={tamanoLetra}
                tonalidadActual={tonalidadActual && nombrar(tonalidadActual)}
                mostrarAcordes={mostrarAcordes}
                simple={facil}
                sinTamano
                sinTransposicion
                enBarra
                misa={{
                  misaId: misa.id,
                  filaId: fila.id,
                  fijado: tono.fijado,
                  puedeFijar: puede(sesion.sujeto, 'asignar_cantos_misa'),
                }}
              />
            }
            panel={
              <>
                <div className="flex items-center gap-1 px-2 pt-1">
                  {!facil && <Notacion latina={herramientas.latina} />}
                  <ConmutadorTema />
                </div>
                <FilaEnviarComentario />
              </>
            }
          />
        </div>
      </ProveedorDiagramas>
    </>
  )
}
