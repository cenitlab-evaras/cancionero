import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { obtenerCancionero } from '@/lib/datos/cancioneros'
import { obtenerCanto, obtenerPreferenciaLectura, preferenciasDelPerfil } from '@/lib/datos/repertorio'
import { herramientasDelCanto, herramientasDeLectura } from '@/lib/datos/herramientas'
import { recorrido } from '@/lib/motores/misa'
import { tonalidadDeLaFila, tonoEnLaMisa } from '@/lib/motores/tono-en-la-misa'
import { tamanoDeLectura } from '@/lib/motores/tamano-letra'
import { textoContextoLectura, textoFuenteCanto } from '@/lib/motores/lectura-escenario'
import { resumenDeImpresion } from '@/lib/motores/hoja-lectura'
import { analizarReferencia } from '@/lib/motores/referencia'
import { transponer, transponerAcorde } from '@/lib/motores/transponer'
import { acordesDeCanto } from '@/lib/motores/acordes-de-canto'
import { basico } from '@/lib/motores/acorde-basico'
import { semitonosQueSeTocan, textoCejilla, tonoQueSeToca } from '@/lib/motores/cejilla'
import { buscarDigitaciones } from '@/lib/motores/buscar-digitacion'
import { DIGITACIONES } from '@/lib/motores/digitaciones'
import { americanaALatina } from '@/lib/motores/notacion-latina'
import Cabecera from '@/app/componentes/cabecera'
import Cifrado from '@/app/componentes/cifrado'
import DarTono from '@/app/componentes/dar-tono'
import Ayuda from '@/app/componentes/ayuda'
import Escuchar from '@/app/componentes/escuchar'
import { HojaPartes } from '@/app/componentes/hoja-tamano'
import CartaAcorde from '@/app/componentes/carta-acorde'
import PantallaEncendida from '@/app/componentes/pantalla-encendida'
import { EnlaceIcono, clasesBotonIcono } from '@/app/componentes/boton-icono'
import BarraLecturaEscenario from '@/app/componentes/barra-lectura-escenario'
import { IconoVolver } from '@/app/componentes/iconos'
import { CascaronCarta, HojaDiagramas, ProveedorDiagramas, ZonaAcordes } from '@/app/repertorio/[cantoId]/diagramas'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Cancionero') }

/**
 * Leer un canto dentro de un cancionero: la misma lectura que la de una
 * celebración (cifrado, barra C, diagramas, siguiente), con el tono que fijó
 * el dueño para esa fila. Sin lecturas ni «Terminar la celebración».
 */
export default async function LecturaCancioneroPage({
  params,
}: {
  params: Promise<{ id: string; filaId: string }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const { id, filaId } = await params
  const cancionero = await obtenerCancionero(id, sesion.usuarioId)

  if (!cancionero) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-4 py-10">
          <h1 className="text-lg font-bold text-peligro">No tienes acceso a este cancionero</h1>
          <Link href="/cancioneros" className={clasesBotonIcono('borde', 'mt-6 px-4')}>
            Volver a los cancioneros
          </Link>
        </main>
      </>
    )
  }

  const fila = cancionero.cantos.find((c) => c.id === filaId)
  if (!fila) redirect(`/cancioneros/${id}`)

  const esMio = cancionero.perfilId === sesion.usuarioId
  const [canto, { transposicion: transposicionPersonal, basico: basicoActivo }, perfil] = await Promise.all([
    obtenerCanto(fila.cantoId),
    obtenerPreferenciaLectura(fila.cantoId),
    preferenciasDelPerfil(),
  ])
  if (!canto) redirect(`/cancioneros/${id}`)

  const mostrarAcordes = perfil.mostrarAcordes
  const tamanoLetra = tamanoDeLectura(sesion.nivel, perfil.tamanoLetra, perfil.tamanoElegido)
  // La misma regla que la celebración: manda el tono fijado de la fila; sin
  // fijar, el personal de cada uno.
  const tono = tonoEnLaMisa(fila.transposicion, transposicionPersonal)
  const transposicion = tono.semitonos
  const paso = recorrido(cancionero.cantos, filaId)

  const cifradoTranspuesto = transponer(canto.cifrado, semitonosQueSeTocan(transposicion, canto.cejilla))
  const cifradoEnPantalla = basicoActivo ? basico(cifradoTranspuesto) : cifradoTranspuesto
  const tonalidadActual = canto.tonalidadOriginal ? transponerAcorde(canto.tonalidadOriginal, transposicion) : null

  const acordes = mostrarAcordes ? acordesDeCanto(cifradoEnPantalla) : []
  const diagramas = acordes.map((nombre) => ({ nombre, digitaciones: buscarDigitaciones(nombre, DIGITACIONES) }))

  const herramientas = await herramientasDelCanto(sesion, perfil.herramientas, canto.id)
  const herramientasLectura = herramientasDeLectura(herramientas, 'alta')
  const nombrar = (acorde: string) => (herramientasLectura.latina ? americanaALatina(acorde) : acorde)
  const primerAcorde = acordesDeCanto(cifradoEnPantalla)[0] ?? null
  const tonoParaDar = tonalidadActual ?? (primerAcorde ? tonoQueSeToca(primerAcorde, -canto.cejilla) : null)
  const lineaCejilla = textoCejilla({
    cejilla: canto.cejilla,
    tocas: tonoParaDar ? nombrar(tonoQueSeToca(tonoParaDar, canto.cejilla)) : null,
    suena: tonoParaDar ? nombrar(tonoParaDar) : null,
  })
  const contextoLectura = textoContextoLectura({
    posicion: paso.posicion,
    total: paso.total,
    momento: fila.rotulo ?? '',
    tono: tonalidadActual ? nombrar(tonalidadActual) : null,
  })
  const referencia = analizarReferencia(canto.referenciaUrl)
  const resumenImpreso = resumenDeImpresion({
    autor: canto.autor,
    tono: tonalidadActual ? nombrar(tonalidadActual) : null,
    cejilla: lineaCejilla,
    basico: basicoActivo,
    soloLetra: !mostrarAcordes,
  })
  const fuenteCanto = textoFuenteCanto({
    fuenteTitulo: canto.fuenteTitulo,
    fuenteNumero: canto.fuenteNumero,
    fuentePagina: canto.fuentePagina,
  })
  const siguiente = paso.siguiente
    ? {
        href: `/cancioneros/${cancionero.id}/${paso.siguiente}`,
        titulo: cancionero.cantos.find((c) => c.id === paso.siguiente)?.titulo ?? null,
      }
    : { href: `/cancioneros/${cancionero.id}`, titulo: null }

  return (
    <>
      <PantallaEncendida />
      <ProveedorDiagramas acordes={acordes}>
        <main
          className={`mx-auto w-full max-w-2xl flex-1 pb-24 print:pb-0 ${perfil.columnas === 2 ? 'lg:max-w-5xl' : ''}`}
          data-feedback-titulo={canto.titulo}
          data-feedback-tono={tonalidadActual ? nombrar(tonalidadActual) : undefined}
          data-feedback-letra={tamanoLetra}
          data-feedback-acordes={String(mostrarAcordes)}
        >
          <div className="sticky top-0 z-(--z-cabecera) flex items-center gap-1 border-b border-borde bg-fondo py-1 pr-1 pl-1 print:hidden">
            <EnlaceIcono href={`/cancioneros/${cancionero.id}`} etiqueta="Volver al cancionero">
              <IconoVolver />
            </EnlaceIcono>
            <div className="min-w-0 flex-1 px-1">
              <span className="block truncate text-sm text-texto-tenue">{cancionero.titulo}</span>
            </div>
            <HojaPartes
              misaId={cancionero.id}
              hrefBase={`/cancioneros/${cancionero.id}`}
              titulo="Cantos del cancionero"
              actualId={fila.id}
              cantos={cancionero.cantos.map((c) => ({
                id: c.id,
                titulo: c.titulo,
                momentoNombre: c.rotulo ?? '',
                tono: tonalidadDeLaFila(c.tonalidadOriginal, c.transposicion),
              }))}
            />
            <Ayuda />
          </div>

          <div className="px-4 pt-4">
            {contextoLectura && <p className="text-xs text-texto-tenue">{contextoLectura}</p>}
            <h1 className="titulo-libro mt-0.5 text-[1.5rem] leading-tight">{canto.titulo}</h1>
            {fila.archivado && <p className="mt-1 text-sm text-texto-tenue">Este canto está archivado en el repertorio.</p>}
            {(canto.autor || canto.tonalidadOriginal || (herramientas.darTono && tonoParaDar)) && (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-texto-tenue print:hidden">
                {[canto.autor, canto.tonalidadOriginal ? `original en ${nombrar(canto.tonalidadOriginal)}` : null]
                  .filter(Boolean)
                  .join(' · ')}
                {herramientas.darTono && tonoParaDar && <DarTono tonalidad={tonoParaDar} etiqueta={nombrar(tonoParaDar)} />}
              </p>
            )}
            {resumenImpreso && <p className="mt-1 hidden text-sm text-texto-tenue print:block">{resumenImpreso}</p>}
            {referencia && (
              <div className="mt-2 print:hidden">
                <Escuchar referencia={referencia} titulo={canto.titulo} />
              </div>
            )}
          </div>

          <div className="mt-5 px-4">
            <ZonaAcordes>
              <Cifrado
                cifrado={cifradoEnPantalla}
                tamano={tamanoLetra}
                // 2026-12-27 · Sin tamaño elegido, la letra se ajusta al ancho.
                ajustar={!perfil.tamanoElegido}
                mostrarAcordes={mostrarAcordes}
                herramientas={herramientasLectura}
                columnas={perfil.columnas}
                tocables
              />
            </ZonaAcordes>
          </div>

          {fuenteCanto && <p className="mt-4 px-4 text-xs text-texto-tenue">{fuenteCanto}</p>}
          {mostrarAcordes && acordes.length === 0 && (
            <p className="mt-6 px-4 text-sm text-texto-tenue print:hidden">Este canto no tiene acordes escritos.</p>
          )}
        </main>

        <div className="relative sticky bottom-0 z-(--z-cabecera) print:hidden">
          {acordes.length > 0 && (
            <HojaDiagramas>
              {diagramas.map((d, i) => (
                <CascaronCarta key={i} indice={i}>
                  <CartaAcorde key={d.nombre} nombre={nombrar(d.nombre)} digitaciones={d.digitaciones} />
                </CascaronCarta>
              ))}
            </HojaDiagramas>
          )}
          <BarraLecturaEscenario
            cantoId={canto.id}
            tituloCanto={canto.titulo}
            coroId={cancionero.coroId}
            transposicion={transposicion}
            tonalidad={tonalidadActual ? nombrar(tonalidadActual) : null}
            tonalidadOriginal={canto.tonalidadOriginal ? nombrar(canto.tonalidadOriginal) : null}
            mostrarTono={mostrarAcordes}
            cejilla={lineaCejilla}
            cancionero={{ cancioneroId: cancionero.id, filaId: fila.id, fijado: tono.fijado, puedeFijar: esMio }}
            tamanoLetra={tamanoLetra}
            ajustada={!perfil.tamanoElegido}
            columnas={perfil.columnas}
            mostrarAcordes={mostrarAcordes}
            basico={basicoActivo}
            latina={herramientas.latina}
            siguiente={siguiente}
          />
        </div>
      </ProveedorDiagramas>
    </>
  )
}
