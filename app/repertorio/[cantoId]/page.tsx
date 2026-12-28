import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { celebracionesDelCanto } from '@/lib/datos/celebraciones'
import ChipsCelebracion from '@/app/celebraciones/chips-canto'
import CorazonLectura from '@/app/favoritas/corazon-lectura'
import BotonCompartir from '@/app/compartido/boton-compartir'
import { enlaceDe } from '@/lib/datos/enlace-publico'
import AgregarACancionero from '@/app/cancioneros/agregar-a-cancionero'
import { misCancionerosParaAgregar } from '@/lib/datos/cancioneros'
import { esFavorito } from '@/lib/datos/favoritos'
import { puede } from '@/lib/permisos'
import { obtenerCanto, obtenerPreferenciaLectura, preferenciasDelPerfil } from '@/lib/datos/repertorio'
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
import { basico } from '@/lib/motores/acorde-basico'
import { semitonosQueSeTocan, textoCejilla, tonoQueSeToca } from '@/lib/motores/cejilla'
import { buscarDigitaciones } from '@/lib/motores/buscar-digitacion'
import { DIGITACIONES } from '@/lib/motores/digitaciones'
import { etiquetaEstado } from '@/lib/motores/estado-canto'
import { tamanoDeLectura } from '@/lib/motores/tamano-letra'
import { textoFuenteCanto } from '@/lib/motores/lectura-escenario'
import { resumenDeImpresion } from '@/lib/motores/hoja-lectura'
import { analizarReferencia } from '@/lib/motores/referencia'
import Escuchar from '@/app/componentes/escuchar'
import { volverDeLectura } from '@/lib/motores/volver'
import Cabecera from '@/app/componentes/cabecera'
import PantallaEncendida from '@/app/componentes/pantalla-encendida'
import { EnlaceIcono, clasesBotonIcono } from '@/app/componentes/boton-icono'
import { IconoDesplegar, IconoVolver } from '@/app/componentes/iconos'
import Cifrado from '@/app/componentes/cifrado'
import DarTono from '@/app/componentes/dar-tono'
import { herramientasDelCanto, herramientasDeLectura } from '@/lib/datos/herramientas'
import { americanaALatina } from '@/lib/motores/notacion-latina'
import CartaAcorde from '@/app/componentes/carta-acorde'
import BarraLecturaEscenario from '@/app/componentes/barra-lectura-escenario'
import HistorialDelCanto from './historial-canto'
import Sugerir from './sugerir'
import CorregirAcorde from './corregir'
import MarcarQuienCanta from './marcar-quien-canta'
import EditorAcordes, { BarraEdicion } from './editor-acordes'
import { AvisoCambiosSinGuardar, EnlaceProtegido } from './edicion'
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
  searchParams: Promise<{ desde?: string; q?: string; volver?: string; editar?: string }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const { cantoId } = await params
  const { desde, q, volver: vuelta, editar } = await searchParams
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
  // «Editar acordes» (2026-12-25): el modo vive en la URL para que «atrás»
  // primero salga del modo. Sin `editar_canto`, el parámetro no hace nada.
  const puedeEditar = puede(sesion.sujeto, 'editar_canto')
  const editando = editar === '1' && puedeEditar
  const conservar = new URLSearchParams()
  if (desde) conservar.set('desde', desde)
  if (q) conservar.set('q', q)
  if (vuelta) conservar.set('volver', vuelta)
  const lecturaHref = `/repertorio/${cantoId}${conservar.size ? `?${conservar}` : ''}`
  conservar.set('editar', '1')
  const editarAcordesHref = `/repertorio/${cantoId}?${conservar}`

  const [canto, { transposicion, basico: basicoActivo }, perfil, historial, mias, misas, versiones, partitura, celebraciones, favorito, misCancioneros, enlacePublico] = await Promise.all([
    obtenerCanto(cantoId),
    obtenerPreferenciaLectura(cantoId),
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
    // 2026-12-25 · «Agregar a un cancionero». Aditivo como el ♡.
    puede(sesion.sujeto, 'armar_cancionero')
      ? misCancionerosParaAgregar(sesion.usuarioId, coroId, cantoId).catch(() => null)
      : Promise.resolve(null),
    // 2026-12-27 · El enlace público solo lo ve el director (la RLS lo decide).
    puede(sesion.sujeto, 'editar_canto') ? enlaceDe('canto', cantoId).catch(() => null) : Promise.resolve(null),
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
  // Cejilla (2026-12-25): con cejilla c, los acordes se muestran como se TOCAN,
  // `n − c`; el tono que SUENA sigue siendo el de n (`tonalidadActual`). Sin
  // cejilla, `tocados === transposicion` y nada cambia.
  const tocados = semitonosQueSeTocan(transposicion, canto.cejilla)
  // El cifrado REAL tal como se toca: con él se corrige y se marca. «Corregir»
  // recibe `tocados`, no `transposicion`: la acción compara la
  // vista con `transponer(cifrado guardado, tocados)` y devuelve el acorde al
  // tono guardado con `-tocados`, así que funcionan igual con cejilla.
  const cifradoTranspuesto = transponer(canto.cifrado, tocados)
  // Acordes básicos (2026-12-25): después de transponer, para que el básico
  // quede en el tono elegido. Lo que se ve y los diagramas salen de acá.
  const cifradoEnPantalla = basicoActivo ? basico(cifradoTranspuesto) : cifradoTranspuesto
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
    digitaciones: buscarDigitaciones(nombre, DIGITACIONES),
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
  // Sin tonalidad declarada, el primer acorde: casi siempre es el tono. El que
  // SUENA: con cejilla, el primer acorde que se toca subido c semitonos.
  const primerAcorde = acordesDeCanto(cifradoEnPantalla)[0] ?? null
  const tonoParaDar =
    tonalidadActual ?? (primerAcorde ? tonoQueSeToca(primerAcorde, -canto.cejilla) : null)
  // «Cejilla 2 · tocas G, suena A», en el desplegable del tono.
  const lineaCejilla = textoCejilla({
    cejilla: canto.cejilla,
    tocas: tonoParaDar ? nombrar(tonoQueSeToca(tonoParaDar, canto.cejilla)) : null,
    suena: tonoParaDar ? nombrar(tonoParaDar) : null,
  })
  // Si el canto ya tiene marcado quién canta alguna estrofa. Se consulta acá
  // (y no dentro del cifrado) porque el aviso vive al pie: el cifrado ya no
  // planifica nada encima de la letra (2026-11-17).
  const marcado = renderizarCifrado(cifradoEnPantalla, {
    ancho: 42,
    mostrarAcordes,
    latina: herramientasLectura.latina,
  }).quienCanta.some(Boolean)

  // El enlace de referencia, ya decidido: incrustar (YouTube) o abrir fuera.
  const referencia = analizarReferencia(canto.referenciaUrl)

  // La línea bajo el título de la hoja impresa (2026-12-25): lo que se ve.
  const resumenImpreso = resumenDeImpresion({
    autor: canto.autor,
    tono: tonalidadActual ? nombrar(tonalidadActual) : null,
    cejilla: lineaCejilla,
    basico: basicoActivo,
    soloLetra: !mostrarAcordes,
  })

  // La fuente del cancionero al pie, visible sin abrir «Sobre este canto».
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

  if (editando) {
    // Siempre el cifrado GUARDADO: sin transposición, sin «Básico» y con los
    // acordes a la vista aunque la persona lea en modo Letra. Editar en otro
    // tono obligaría a traducir cada movimiento; no hace falta.
    const tonoOriginal = canto.tonalidadOriginal ?? acordesDeCanto(canto.cifrado)[0] ?? null
    return (
      <>
        <PantallaEncendida />
        <main className="mx-auto w-full max-w-2xl flex-1 pb-40" data-feedback-titulo={canto.titulo}>
          <div className="sticky top-0 z-(--z-cabecera) flex items-center gap-1 border-b border-borde bg-fondo py-1 pr-14 pl-1">
            {/* El ← sale del modo a la lectura: si quedan cambios, ahí está el aviso. */}
            <EnlaceIcono href={lecturaHref} replace etiqueta="Salir de la edición">
              <IconoVolver />
            </EnlaceIcono>
            <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-texto-tenue">
              Editar acordes · {canto.titulo}
            </h1>
          </div>
          <p className="mx-4 mt-3 rounded-lg border border-borde bg-superficie px-3 py-2 text-sm text-texto-tenue">
            Editando en el tono original
            {tonoOriginal && (
              <>
                {' '}(<span className="font-cifrado font-bold text-acorde">{tonoOriginal}</span>)
              </>
            )}
            . Al soltar, el acorde va a la sílaba más cercana.
          </p>
          <div className="mt-5 px-4">
            <EditorAcordes cantoId={canto.id} cifrado={canto.cifrado} tamano={tamanoLetra} />
          </div>
        </main>
        <div className="sticky bottom-0 z-(--z-cabecera)">
          <BarraEdicion cantoId={canto.id} lecturaHref={lecturaHref} />
        </div>
      </>
    )
  }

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
        // En dos columnas (2026-12-25) la lectura se ensancha desde 1024 px.
        className={`mx-auto w-full max-w-2xl flex-1 pb-24 print:pb-0 ${perfil.columnas === 2 ? 'lg:max-w-5xl' : ''}`}
        data-feedback-titulo={canto.titulo}
        data-feedback-tono={tonalidadActual ? nombrar(tonalidadActual) : undefined}
        data-feedback-letra={tamanoLetra}
        data-feedback-acordes={String(mostrarAcordes)}
        data-feedback-cejilla={canto.cejilla ? String(canto.cejilla) : undefined}
      >
        {/* Para el teclado (auditoría UX 2026-12-25): cada acorde es un botón y
            hay que pasar decenas antes de la barra. Visible solo con foco. */}
        <a
          href="#controles-lectura"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-superficie-alta focus:px-4 focus:py-3 focus:text-sm focus:font-bold focus:text-texto"
        >
          Ir a los controles
        </a>
        {/* La cinta (maqueta «Teleprompter», 2026-11-18): volver y el nombre, y
            nada más. Los controles no viven acá: se piden tocando un borde o el
            la barra de abajo (barra de lectura C). */}
        <div className="sticky top-0 z-(--z-cabecera) flex items-center gap-1 border-b border-borde bg-fondo py-1 pr-14 pl-1 print:hidden">
          {/* Protegido: con cambios de «Editar acordes» sin guardar, lleva al aviso. */}
          <EnlaceProtegido
            cantoId={canto.id}
            href={volver.href}
            aria-label={volver.etiqueta}
            title={volver.etiqueta}
            className={clasesBotonIcono('plano')}
          >
            <IconoVolver />
          </EnlaceProtegido>
          <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-texto-tenue">
            {canto.titulo}
          </h1>
          {misCancioneros && (
            <AgregarACancionero cantoId={canto.id} tituloCanto={canto.titulo} cancioneros={misCancioneros} />
          )}
          <BotonCompartir
            tipo="canto"
            id={canto.id}
            titulo={canto.titulo}
            rutaInterna={`/repertorio/${canto.id}`}
            puedeEnlacePublico={puede(sesion.sujeto, 'editar_canto')}
            tokenInicial={enlacePublico}
          />
          <CorazonLectura cantoId={canto.id} anclado={favorito} />
        </div>

        {/* 2026-12-25 · El dueño: arriba sobra el contexto. El momento ya lo da
            la lista y el tono vive en la barra; autor, estado y tono original
            bajan al pie, junto a la fuente. Arriba queda solo «Dar el tono». */}
        {/* La cabecera de la hoja impresa (2026-12-25): la cinta no se imprime,
            así que el título, el tono y la cejilla van acá, solo en papel. */}
        <div className="hidden px-4 print:block">
          <p className="font-titulo text-2xl leading-tight font-extrabold text-texto">{canto.titulo}</p>
          {resumenImpreso && <p className="mt-1 text-sm text-texto-tenue">{resumenImpreso}</p>}
        </div>

        {!facil && herramientas.darTono && tonoParaDar && (
          <p className="mt-2 px-4 print:hidden">
            <DarTono tonalidad={tonoParaDar} etiqueta={nombrar(tonoParaDar)} />
          </p>
        )}

        {/* «Escuchar» (2026-12-25): el audio o video que pegó quien dirige.
            Un YouTube se despliega acá, bajo el título; el resto abre aparte. */}
        {referencia && (
          <div className="mt-2 px-4 print:hidden">
            <Escuchar referencia={referencia} titulo={canto.titulo} />
          </div>
        )}

        {partitura && !facil && (
          <div className="print:hidden">
            <PestanasCanto cantoId={canto.id} activa="cifrado" />
          </div>
        )}

        {/* A sangre: el fondo es el papel, sin marco. Pero con su margen: antes
            iba pegado al borde mientras el título tenía 16 px, y los dos bordes
            izquierdos no coincidían. */}
        <div className="mt-5 px-4">
          {/* Los acordes no se arrastran al leer (2026-12-25: se movían sin
              querer). Desde 2026-12-27 el director arrastra la nota YA
              SELECCIONADA (la que abrió la hoja); mover varias sigue en
              «⋯ → Editar acordes». Con «Básico» no: guardaría el simplificado. */}
          <ZonaAcordes
            mover={
              puedeEditar && !basicoActivo && !facil
                ? { cantoId: canto.id, vista: cifradoTranspuesto, transposicion: tocados }
                : undefined
            }
          >
            <Cifrado
              cifrado={cifradoEnPantalla}
              tamano={tamanoLetra}
              // 2026-12-27 · Sin tamaño elegido, la letra se ajusta al ancho.
              ajustar={!perfil.tamanoElegido}
              mostrarAcordes={mostrarAcordes}
              herramientas={herramientasLectura}
              columnas={perfil.columnas}
              // Sin hoja de diagramas (Fácil) un acorde tocable no abre nada:
              // se pinta como texto para no ofrecer un botón inerte.
              tocables={!facil}
            />
          </ZonaAcordes>
        </div>

        {/* Fase 2 Escenario: la fuente del cancionero al pie, visible sin abrir
            «Sobre este canto» (antes vivía solo adentro del `<details>`). */}
        {/* El pie del canto: estado (H10, el miembro tiene que enterarse en
            esta pantalla), autor, tono original y fuente. Solo lo que se sabe. */}
        <div className="mt-6 flex flex-col gap-1 px-4 text-xs text-texto-tenue">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {etiquetaEstado(canto.estado) && (
              <span className="rounded border border-borde-fuerte px-1.5 font-bold text-texto">
                {etiquetaEstado(canto.estado)}
              </span>
            )}
            {[
              canto.autor,
              canto.tonalidadOriginal ? `original en ${nombrar(canto.tonalidadOriginal)}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {fuenteCanto && <p>{fuenteCanto}</p>}
        </div>

        {/* El aviso es solo para el canto que NO TIENE acordes. Con los acordes
            apagados a propósito, decir "no tiene acordes" sería mentir (H11). */}
        {mostrarAcordes && acordes.length === 0 && (
          <p className="mt-6 px-4 text-sm text-texto-tenue print:hidden">Este canto no tiene acordes escritos.</p>
        )}

        {/* Lo que se decide planificando, plegado (2026-11-19): el canto
            termina en el canto. Historial, fuente, tesitura, quién canta,
            correcciones y proponer quedan a un toque. Es un `<details>` nativo:
            abre sin JavaScript, con teclado y con lector de pantalla. */}
        {!facil && (
        <details className="group mt-8 border-t border-borde px-4 pt-6 print:hidden">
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
              <MarcarQuienCanta cantoId={canto.id} cifrado={cifradoTranspuesto} />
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
      <div className="relative sticky bottom-0 z-(--z-cabecera) print:hidden">
        {/* Las láminas de diagramas son de Media y Alta: en Fácil la lectura es
            letra sola, aunque la tarea muestre el cifrado. */}
        {!facil && acordes.length > 0 && (
          <HojaDiagramas
            pie={
              // H19-B · Corregir es escribir el canto: solo para quien puede
              // editarlo. La action y la RLS lo vuelven a decidir. Con «Básico»
              // no se monta: corregir un simplificado guardaría algo que no
              // está en el cifrado real.
              puede(sesion.sujeto, 'editar_canto') && !basicoActivo ? (
                <CorregirAcorde
                  cantoId={canto.id}
                  cifrado={cifradoTranspuesto}
                  transposicion={tocados}
                />
              ) : null
            }
          >
            {diagramas.map((d, i) => (
              <CascaronCarta key={i} indice={i}>
                {/* El SVG se dibuja en el SERVIDOR y baja pintado. */}
                <CartaAcorde
                  key={d.nombre}
                  nombre={nombrar(d.nombre)}
                  digitaciones={d.digitaciones}
                />
              </CascaronCarta>
            ))}
          </HojaDiagramas>
        )}

        {/* Cambios de «Editar acordes» sin guardar (se salió con «atrás» o el ←):
            el aviso va pegado a la barra, siempre a la vista. */}
        <AvisoCambiosSinGuardar cantoId={canto.id} editarHref={editarAcordesHref} />

        {/* La barra de lectura C (2026-12-25): tono, letra, avance y «⋯», cada
            uno con su desplegable hacia arriba. Reemplaza a la barra Escenario
            y a su panel plegable; el auto-scroll vive en la barra. */}
        <BarraLecturaEscenario
          cantoId={canto.id}
          tituloCanto={canto.titulo}
          coroId={sesion.coroActivo!.id}
          transposicion={transposicion}
          tonalidad={tonalidadActual ? nombrar(tonalidadActual) : null}
          tonalidadOriginal={canto.tonalidadOriginal ? nombrar(canto.tonalidadOriginal) : null}
          mostrarTono={mostrarAcordes && !facil}
          cejilla={lineaCejilla}
          tamanoLetra={tamanoLetra}
          ajustada={!perfil.tamanoElegido}
          columnas={perfil.columnas}
          mostrarAcordes={mostrarAcordes}
          basico={basicoActivo}
          latina={herramientas.latina}
          verNotacion={!facil}
          editarHref={puedeEditar ? `/repertorio/${canto.id}/editar` : undefined}
          editarAcordesHref={puedeEditar && acordesDeCanto(canto.cifrado).length > 0 ? editarAcordesHref : undefined}
          compararHref={puede(sesion.sujeto, 'comparar_version') ? `/repertorio/${canto.id}/comparar` : undefined}
          sirvePara={
            celebraciones ? (
              <ChipsCelebracion
                cantoId={canto.id}
                catalogo={celebraciones.catalogo}
                marcadas={celebraciones.marcadas}
                sugeridas={celebraciones.sugeridas}
                puedeMarcar={puede(sesion.sujeto, 'marcar_celebracion')}
              />
            ) : undefined
          }
        />
      </div>
      </ProveedorDiagramas>
    </>
  )
}
