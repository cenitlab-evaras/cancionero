import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { celebracionesDelCanto } from '@/lib/datos/celebraciones'
import ChipsCelebracion from '@/app/celebraciones/chips-canto'
import CorazonLectura from '@/app/favoritas/corazon-lectura'
import { esFavorito } from '@/lib/datos/favoritos'
import { puede } from '@/lib/permisos'
import { obtenerCanto, obtenerTransposicion, preferenciasDelPerfil } from '@/lib/datos/repertorio'
import { historialDelCanto, hoyISO } from '@/lib/datos/historial'
import { historialDeCanto } from '@/lib/motores/historial'
import { misSugerencias } from '@/lib/datos/sugerencias'
import { contarVersiones } from '@/lib/datos/versiones'
import { misasDelCoro } from '@/lib/datos/misas'
import { partituraPublicada } from '@/lib/datos/partitura'
import { lecturasDeVariasMis, type LecturaGuardada } from '@/lib/datos/lecturas'
import type { TipoDeLectura } from '@/lib/motores/lecturas'
import { agruparMisas } from '@/lib/motores/agenda'
import { renderizarCifrado } from '@/lib/motores/renderizar-cifrado'
import { transponer, transponerAcorde } from '@/lib/motores/transponer'
import { acordesDeCanto } from '@/lib/motores/acordes-de-canto'
import { buscarDigitacion } from '@/lib/motores/buscar-digitacion'
import { DIGITACIONES } from '@/lib/motores/digitaciones'
import { etiquetaEstado } from '@/lib/motores/estado-canto'
import { tamanoDeLectura } from '@/lib/motores/tamano-letra'
import { textoContextoLectura, textoFuenteCanto } from '@/lib/motores/lectura-escenario'
import { volverDeLectura } from '@/lib/motores/volver'
import Cabecera from '@/app/componentes/cabecera'
import { FilaEnviarComentario } from '@/app/componentes/feedback/disparador-feedback'
import PantallaEncendida from '@/app/componentes/pantalla-encendida'
import { EnlaceIcono, clasesBotonIcono } from '@/app/componentes/boton-icono'
import ConmutadorTema from '@/app/componentes/conmutador-tema'
import { IconoDesplegar, IconoEditar, IconoVolver } from '@/app/componentes/iconos'
import Cifrado from '@/app/componentes/cifrado'
import DarTono from '@/app/componentes/dar-tono'
import { herramientasDelCanto, herramientasDeLectura } from '@/lib/datos/herramientas'
import { americanaALatina } from '@/lib/motores/notacion-latina'
import CartaAcorde from '@/app/componentes/carta-acorde'
import BarraLecturaEscenario from '@/app/componentes/barra-lectura-escenario'
import Controles from './controles'
import Notacion from './notacion'
import HistorialDelCanto from './historial-canto'
import Sugerir from './sugerir'
import CorregirAcorde from './corregir'
import MarcarQuienCanta from './marcar-quien-canta'
import PestanasCanto from './pestanas'
import {
  CascaronCarta,
  HojaDiagramas,
  ProveedorDiagramas,
  ZonaAcordes,
} from './diagramas'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Canto') }

/**
 * Vista de lectura. Es LA pantalla del producto: se usa de pie, con la guitarra
 * puesta, en la luz baja de una iglesia.
 *
 * Por eso el cifrado va a sangre, sin tarjeta que lo enmarque: el fondo es el
 * papel, y un marco robaría ancho justo donde el ancho decide cuánto se lee.
 *
 * Y por eso esta ruta distingue "no existe" de "no tienes acceso": la RLS no da
 * error, da CERO FILAS, y una pantalla vacía haría creer que el canto no existe
 * (PRD §14).
 */
export default async function CantoPage({
  params,
  searchParams,
}: {
  params: Promise<{ cantoId: string }>
  searchParams: Promise<{ desde?: string; q?: string; volver?: string }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const { cantoId } = await params
  const { desde, q, volver: vuelta } = await searchParams
  // El ← devuelve al lugar del que se llegó (Favoritas, Buscar…); sin origen,
  // a la casa que toca según el nivel y el rol. La lista cerrada vive en el
  // motor, con su test. `q` conserva el término cuando el origen fue una
  // búsqueda (spec §Interacción).
  const volver = volverDeLectura(
    desde,
    sesion.nivel,
    sesion.sujeto.rolLocal === 'director' ? 'director' : 'miembro',
    q,
    vuelta
  )
  // H17 · sólo se consulta si hay a quién ofrecerle proponer.
  const puedeSugerir = puede(sesion.sujeto, 'sugerir_canto')
  // H19-A · sólo se cuenta si esta persona puede abrir el historial.
  const puedeVerVersiones = puede(sesion.sujeto, 'ver_versiones_canto')
  const coroId = sesion.coroActivo?.id ?? ''
  // Historial, versiones y sugerencias solo se usan para la gestión del
  // director/admin: el miembro lee limpio (2026-12-18). El nivel se retiró de
  // la presentación; lo que se ofrece lo decide el rol y `puede()`.
  const gestion = sesion.sujeto.rolLocal === 'director' || sesion.sujeto.rol === 'admin'

  const [canto, transposicion, perfil, historial, mias, misas, versiones, partitura, celebraciones, favorito] = await Promise.all([
    obtenerCanto(cantoId),
    obtenerTransposicion(cantoId),
    // H11 y 2026-10-17 · Acordes sí/no y tamaño de letra son de la PERSONA, no
    // del canto: por eso no llevan `cantoId`.
    preferenciasDelPerfil(),
    // H13 · Cero tablas nuevas: esto lee las misas que armó H6.
    gestion
      ? historialDelCanto(coroId, cantoId)
      : Promise.resolve(historialDeCanto([], hoyISO())),
    puedeSugerir ? misSugerencias(coroId) : Promise.resolve([]),
    puedeSugerir ? misasDelCoro(coroId) : Promise.resolve([]),
    // H19-A · cuántas veces se corrigió el cifrado. Se calcula al leer.
    gestion && puedeVerVersiones ? contarVersiones(cantoId) : Promise.resolve(0),
    // H23 · la pestaña «Ensayar» existe solo si hay partitura que ver.
    puede(sesion.sujeto, 'ensayar_canto') ? partituraPublicada(cantoId) : Promise.resolve(null),
    // 2026-12-24 · Matrimonio, Bautizo: aditivo, si falla no tumba la lectura.
    puede(sesion.sujeto, 'sugerir_celebracion')
      ? celebracionesDelCanto(cantoId, sesion.usuarioId).catch(() => null)
      : Promise.resolve(null),
    // 2026-12-25 · El ♡ de la cinta. Aditivo: si falla, se muestra vacío.
    esFavorito(cantoId).catch(() => false),
  ])

  // Proponer para una misa que ya pasó no tiene sentido; la lista sin fecha sí,
  // porque es una lista de trabajo abierta (§18-6).
  const agenda = agruparMisas(misas, hoyISO())
  const misasProximas = [...agenda.proximas, ...agenda.sinFecha]

  // H30 · qué se lee en cada misa próxima, para mostrarlo al elegirla al proponer.
  // Solo las partes (tipo, cita y texto); la procedencia no se dibuja acá.

  if (!canto) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-4 py-10">
          <h1 className="text-lg font-semibold text-peligro">No tienes acceso a este canto</h1>
          <p className="mt-2 max-w-prose text-sm text-texto-tenue">
            Pertenece a un coro del que no eres parte, o ya no existe.
          </p>
          <Link href="/repertorio" className={clasesBotonIcono('borde', 'mt-6 px-4')}>
            Volver a las canciones
          </Link>
        </main>
      </>
    )
  }

  // H30 · qué se lee en cada misa próxima, para mostrarlo al elegirla al proponer.
  // Solo las partes (tipo, cita y texto); la procedencia no se dibuja acá. La
  // carga va DESPUÉS de `if (!canto)`: no se pregunta por lecturas si el canto
  // no existe, y un error de `misa_lectura` se degrada a «sin lecturas».
  const lecturasPorMisa: Record<
    string,
    { tipo: TipoDeLectura; referencia: string; texto: string }[]
  > = {}
  if (puedeSugerir) {
    const mapa = await lecturasDeVariasMis(misasProximas.map((m) => m.id)).catch(
      () => new Map<string, LecturaGuardada[]>(),
    )
    for (const [id, lista] of mapa) {
      lecturasPorMisa[id] = lista.map(({ tipo, referencia, texto }) => ({ tipo, referencia, texto }))
    }
  }

  // El cifrado guardado no cambia nunca: la transposición se aplica ACÁ, al
  // leer, sobre los semitonos de la preferencia (PRD decisión 10).
  //
  // El cifrado no depende de ningún nivel: depende de la preferencia de la
  // persona (2026-12-02). Quien eligió Tocar ve acordes y tono; quien eligió
  // Leer no los ve. Siguen apagándose en el MOTOR, no con CSS: sin acordes, no
  // salen en el HTML.
  // El tamaño, si la persona nunca tocó «Aa», arranca en Grande.
  // Fase 3 Escenario (2026-12-18): el portón `facil` se retiró para TODOS — en
  // la lectura no hay niveles, se lee y toca con todo el cifrado.
  const facil = false
  const mostrarAcordes = perfil.mostrarAcordes
  const tamanoLetra = tamanoDeLectura(sesion.nivel, perfil.tamanoLetra, perfil.tamanoElegido)
  const cifradoEnPantalla = transponer(canto.cifrado, transposicion)
  const tonalidadActual = canto.tonalidadOriginal
    ? transponerAcorde(canto.tonalidadOriginal, transposicion)
    : null

  // LOS DIAGRAMAS SE CALCULAN SOBRE EL CIFRADO YA TRANSPUESTO (PRD §9).
  // Si acá dijera `canto.cifrado`, con +2 la pantalla mostraría F# y el
  // diagrama dibujaría E. De acá para abajo `canto.cifrado` no se vuelve a
  // nombrar: hay una sola fuente de la lista de acordes.
  //
  // Con los acordes apagados la lista queda vacía a propósito (H11): sin
  // acordes a la vista, un diagrama no dibuja nada que se pueda relacionar con
  // la pantalla. Eso apaga la hoja de H5 sin tocar una línea de su código.
  const acordes = mostrarAcordes ? acordesDeCanto(cifradoEnPantalla) : []
  const diagramas = acordes.map((nombre) => ({
    nombre,
    digitacion: buscarDigitacion(nombre, DIGITACIONES),
  }))

  // Las «Herramientas» que prendió esta persona (2026-10-17). En Do-Re-Mi solo
  // cambia lo que se LEE: los diagramas y la transposición siguen en americano.
  const herramientas = await herramientasDelCanto(sesion, perfil.herramientas, canto.id)
  // Fase 3 Escenario: sin portón por nivel, la lectura lleva todas las
  // herramientas que la persona prendió; el marcado de quién canta sigue
  // saliendo solo para quien puede editar (`herramientasDelCanto` ya lo corta).
  const herramientasLectura = herramientasDeLectura(herramientas, 'alta')
  const nombrar = (acorde: string) =>
    herramientasLectura.latina ? americanaALatina(acorde) : acorde
  // Sin tonalidad declarada, el primer acorde: casi siempre es el tono.
  const tonoParaDar = tonalidadActual ?? acordesDeCanto(cifradoEnPantalla)[0] ?? null
  // Si el canto ya tiene marcado quién canta alguna estrofa. Se consulta acá
  // (y no dentro del cifrado) porque el aviso vive al pie: el cifrado ya no
  // planifica nada encima de la letra (2026-11-17).
  const marcado = renderizarCifrado(cifradoEnPantalla, {
    ancho: 42,
    mostrarAcordes,
    latina: herramientasLectura.latina,
  }).quienCanta.some(Boolean)

  // Fase 2 Escenario (2026-12-16): la línea de contexto («Momento · Tono E»)
  // y la fuente del cancionero al pie, ambas visibles sin abrir «Sobre este
  // canto».
  const contextoLectura = textoContextoLectura({
    momento: canto.momentos.map((m) => m.nombre).join(', ') || null,
    tono: tonalidadActual ? nombrar(tonalidadActual) : null,
  })
  const fuenteCanto = textoFuenteCanto({
    fuenteTitulo: canto.fuenteTitulo,
    fuenteNumero: canto.fuenteNumero,
    fuentePagina: canto.fuentePagina,
  })

  // La fila plegada (2026-11-19) resume, sin abrirse, lo que hay adentro: las
  // correcciones y si el canto ya se estrenó. `versiones` ya viene en 0 cuando
  // esta persona no puede verlas, y quien no puede leer el canto no llega acá.
  const correcciones =
    versiones === 0
      ? 'sin correcciones'
      : versiones === 1
        ? '1 corrección'
        : `${versiones} correcciones`
  const estreno =
    historial.veces === 0
      ? 'sin estrenar'
      : historial.veces === 1
        ? 'cantado 1 vez'
        : `cantado ${historial.veces} veces`
  const resumenSobreElCanto = `${correcciones} · ${estreno}`

  return (
    <>
      {/* SIN cabecera global, a propósito (§DESIGN: «no hay a dónde navegar
          mientras se toca»). Sus dos filas cuestan 83 px en una pantalla donde
          el contenido ES el producto, y el ← de abajo ya devuelve al
          repertorio. Las pantallas de error de más arriba sí la llevan: ahí
          justamente hace falta poder irse a otro lado. */}

      {/* El proveedor no emite DOM, así que <main> sigue siendo hijo flex
          directo del <body> y conserva su `flex-1`. */}
      <ProveedorDiagramas acordes={acordes}>
      <PantallaEncendida />
      {/* Los `data-feedback-*` viajan como contexto de un comentario
          (`contextoDeLaPantalla`, 2026-12-22): qué canto, en qué tono y cómo se leía. */}
      <main
        className="mx-auto w-full max-w-2xl flex-1 pb-20"
        data-feedback-titulo={canto.titulo}
        data-feedback-tono={tonalidadActual ? nombrar(tonalidadActual) : undefined}
        data-feedback-letra={tamanoLetra}
        data-feedback-acordes={String(mostrarAcordes)}
      >
        {/* La cinta (maqueta «Teleprompter», 2026-11-18): volver y el nombre, y
            nada más. Los controles no viven acá: se piden tocando un borde o el
            botón de arriba a la derecha (PanelLectura). */}
        <div className="sticky top-0 z-(--z-cabecera) flex items-center gap-1 border-b border-borde bg-fondo py-1 pr-14 pl-1">
          <EnlaceIcono href={volver.href} etiqueta={volver.etiqueta}>
            <IconoVolver />
          </EnlaceIcono>
          <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-texto-tenue">
            {canto.titulo}
          </h1>
          <CorazonLectura cantoId={canto.id} anclado={favorito} />
        </div>

        {/* La línea de contexto Escenario (Fase 2): momento y tono de un
            vistazo, como eyebrow de 12 px. El momento salió de la línea de
            abajo: ahora vive acá, que es su lugar en Escenario. */}
        {contextoLectura && (
          <p className="mt-2 px-4 text-xs text-texto-tenue">{contextoLectura}</p>
        )}

        {/* Una línea, y solo con lo que se sabe: sin «Autor no declarado»
            ocupando el mejor lugar de la pantalla. */}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-4 text-sm text-texto-tenue">
          {/* H10 · El miembro tiene que enterarse acá, no solo en el listado:
              esta es la pantalla donde se para a tocar. */}
          {etiquetaEstado(canto.estado) && (
            <span className="rounded border border-borde-fuerte px-1.5 text-sm font-bold text-texto">
              {etiquetaEstado(canto.estado)}
            </span>
          )}
          {[
            canto.autor,
            canto.tonalidadOriginal ? `original en ${nombrar(canto.tonalidadOriginal)}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          {!facil && herramientas.darTono && tonoParaDar && (
            <DarTono tonalidad={tonoParaDar} etiqueta={nombrar(tonoParaDar)} />
          )}
        </p>

        {partitura && !facil && <PestanasCanto cantoId={canto.id} activa="cifrado" />}

        {/* A sangre: el fondo es el papel, sin marco. Pero con su margen: antes
            iba pegado al borde mientras el título tenía 16 px, y los dos bordes
            izquierdos no coincidían. */}
        <div className="mt-5 px-4">
          <ZonaAcordes
            // Solo el director en Alta: arrastrar un acorde a su columna
            // (2026-11-17). Media y Fácil no arrastran; la action lo
            // re-comprueba.
            arrastre={
              puede(sesion.sujeto, 'editar_canto')
                ? { cantoId: canto.id, vista: cifradoEnPantalla, transposicion }
                : undefined
            }
          >
            <Cifrado
              cifrado={cifradoEnPantalla}
              tamano={tamanoLetra}
              mostrarAcordes={mostrarAcordes}
              herramientas={herramientasLectura}
              // Sin hoja de diagramas (Fácil) un acorde tocable no abre nada:
              // se pinta como texto para no ofrecer un botón inerte.
              tocables={!facil}
            />
          </ZonaAcordes>
        </div>

        {/* Fase 2 Escenario: la fuente del cancionero al pie, visible sin abrir
            «Sobre este canto» (antes vivía solo adentro del `<details>`). */}
        {fuenteCanto && <p className="mt-4 px-4 text-xs text-texto-tenue">{fuenteCanto}</p>}

        {/* El aviso es solo para el canto que NO TIENE acordes. Con los acordes
            apagados a propósito, decir "no tiene acordes" sería mentir (H11). */}
        {mostrarAcordes && acordes.length === 0 && (
          <p className="mt-6 px-4 text-sm text-texto-tenue">Este canto no tiene acordes escritos.</p>
        )}

        {/* Lo que se decide planificando, plegado (2026-11-19): el canto
            termina en el canto. Historial, fuente, tesitura, quién canta,
            correcciones y proponer quedan a un toque. Es un `<details>` nativo:
            abre sin JavaScript, con teclado y con lector de pantalla. */}
        {!facil && (
        <details className="group mt-8 border-t border-borde px-4 pt-6">
          <summary className="tactil flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
            <h2
              id="sobre-el-canto"
              className="flex min-w-0 flex-1 flex-col text-[0.9375rem] font-bold text-texto"
            >
              Sobre este canto
              {/* El resumen es de la gestión del director/admin; el miembro ve
                  solo «Sobre este canto». */}
              {gestion && (
                <>
                  <span aria-hidden className="text-sm font-normal text-texto-tenue">
                    {resumenSobreElCanto}
                  </span>
                  <span className="sr-only">{` ${resumenSobreElCanto}`}</span>
                </>
              )}
            </h2>
            <IconoDesplegar className="shrink-0 text-texto-tenue transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
          </summary>

          <div className="mt-3 flex flex-col gap-4">
            {/* La fuente ya se lee al pie, fuera de este `<details>`. Adentro
                queda solo la salvedad sobre la posición de los acordes: solo
                cuando hay acordes en pantalla y hay fuente (H11). */}
            {canto.fuenteTitulo && mostrarAcordes && (
              <p className="max-w-prose text-sm leading-relaxed text-texto-tenue prosa-equilibrada">
                Los acordes son de la fuente; dónde cae cada uno sobre la letra es una estimación
                y se puede corregir a oído.
              </p>
            )}

            {/* H13 · cuánto hace que se cantó y cada cuánto vuelve. Las veces
                que sonó son historial: solo la gestión. */}
            {gestion && <HistorialDelCanto historial={historial} anioActual={hoyISO().slice(0, 4)} />}

            {/* Las herramientas que tocan el cifrado dicen acá lo que falta
                (2026-11-17): la crítica los sacó de antes del primer acorde y
                DESIGN.md manda la planificación al pie. Para el director, el
                marcado de estrofas es esta misma lista, editable. */}
            {herramientas.resaltarMiCuerda && !herramientas.miCuerda && (
              <p className="text-sm text-texto-tenue">
                Para resaltar tu cuerda, elige tu tesitura en{' '}
                <Link href="/mi-perfil" className="underline underline-offset-2 hover:text-texto">
                  Mi perfil
                </Link>
                .
              </p>
            )}
            {gestion && herramientas.marcar ? (
              <MarcarQuienCanta cantoId={canto.id} cifrado={cifradoEnPantalla} />
            ) : (herramientas.quienCanta || herramientas.resaltarMiCuerda) && !marcado ? (
              <p className="text-sm text-texto-tenue">
                Este canto todavía no tiene marcado quién canta cada estrofa.
              </p>
            ) : null}

            {/* H19-A · solo si hubo correcciones. Lo ve quien gestiona el canto:
                el que toca es el que oye que el acorde cambió. */}
            {gestion && versiones > 0 && (
              <Link
                href={`/repertorio/${canto.id}/versiones`}
                className="tactil flex items-center text-sm text-texto-tenue underline underline-offset-2 hover:text-texto"
              >
                {versiones === 1 ? 'Se corrigió 1 vez' : `Se corrigió ${versiones} veces`}: ver qué
                cambió
              </Link>
            )}

            {/* H17 · Proponerlo para un momento o una celebración. Quien puede sugerir
                (todo el coro) lo ve; proponer no es asignar. */}
            {puedeSugerir && (
              <Sugerir
                cantoId={canto.id}
                momentos={canto.momentos}
                misasProximas={misasProximas}
                mias={mias}
                lecturasPorMisa={lecturasPorMisa}
              />
            )}
          </div>
        </details>
        )}
      </main>

      {/* La pila inferior: la hoja de diagramas se apila ENCIMA de los
          controles, que siguen accesibles — hay que poder transponer con la
          hoja abierta. El `sticky` vive acá, no dentro de <Controles>. */}
      <div className="relative sticky bottom-0 z-(--z-cabecera)">
        {/* Las láminas de diagramas son de Media y Alta: en Fácil la lectura es
            letra sola, aunque la tarea muestre el cifrado. */}
        {!facil && acordes.length > 0 && (
          <HojaDiagramas
            pie={
              // H19-B · Corregir es escribir el canto: solo para quien puede
              // editarlo. La action y la RLS lo vuelven a decidir.
              puede(sesion.sujeto, 'editar_canto') ? (
                <CorregirAcorde
                  cantoId={canto.id}
                  cifrado={cifradoEnPantalla}
                  transposicion={transposicion}
                />
              ) : null
            }
          >
            {diagramas.map((d, i) => (
              <CascaronCarta key={i} indice={i}>
                {/* El SVG se dibuja en el SERVIDOR y baja pintado. */}
                <CartaAcorde nombre={nombrar(d.nombre)} digitacion={d.digitacion} />
              </CascaronCarta>
            ))}
          </HojaDiagramas>
        )}

        {/* Fase 2 Escenario: la barra inferior delgada reemplaza a la manija.
            El tono ±, el Aa y los acordes viven acá; el panel de controles
            (auto-scroll, notación, tema, editar) se abre con su botón
            «Controles» y NO se desmonta — el auto-scroll corre adentro.
            El panel deja de dibujar Aa y transposición para no duplicarlos. */}
        <BarraLecturaEscenario
          cantoId={canto.id}
          coroId={sesion.coroActivo!.id}
          transposicion={transposicion}
          tonalidad={tonalidadActual ? nombrar(tonalidadActual) : null}
          mostrarTono={mostrarAcordes && !facil}
          tamanoLetra={tamanoLetra}
          mostrarAcordes={mostrarAcordes}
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
            />
          }
          panel={
            <>
              {/* Las herramientas que no son de tocar (maqueta «Teleprompter»):
                  el interruptor de acordes subió a la barra; «Editar», solo el
                  director. */}
              <div className="flex items-center gap-1 px-2 pt-1">
                {!facil && <Notacion latina={herramientas.latina} />}
                <ConmutadorTema />
                {puede(sesion.sujeto, 'editar_canto') && (
                  <EnlaceIcono href={`/repertorio/${canto.id}/editar`} etiqueta="Editar el canto">
                    <IconoEditar />
                  </EnlaceIcono>
                )}
              </div>
              {celebraciones && (
                <ChipsCelebracion
                  cantoId={canto.id}
                  catalogo={celebraciones.catalogo}
                  marcadas={celebraciones.marcadas}
                  sugeridas={celebraciones.sugeridas}
                  puedeMarcar={puede(sesion.sujeto, 'marcar_celebracion')}
                />
              )}
              {/* Sin avatar en la lectura: el comentario se pide desde acá. */}
              <FilaEnviarComentario />
            </>
          }
        />
      </div>
      </ProveedorDiagramas>
    </>
  )
}
