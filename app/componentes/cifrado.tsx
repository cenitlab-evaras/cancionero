'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { renderizarCifrado, type LineaCifrado } from '@/lib/motores/renderizar-cifrado'
import {
  SEPARACION_PANTALLA,
  columnasDelCifrado,
  columnasEnPantalla,
  type Columnas,
} from '@/lib/motores/hoja-lectura'
import { versoEnPalabras } from '@/lib/motores/verso-en-palabras'
import { tamanoAlAncho } from '@/lib/motores/tamano-letra'
import { useImprimiendo } from './imprimiendo'
import { usePantallaAncha } from './pantalla-ancha'
import {
  atenuarParaMiCuerda,
  nombreDeQuienCanta,
  type QuienCanta,
} from '@/lib/motores/quien-canta'
import type { CuerdaDelCoro } from '@/lib/motores/cuerdas'

/**
 * Pinta el cifrado con los acordes sobre la letra (H2, RF-17).
 *
 * La posición de cada acorde ya viene calculada y probada en
 * `renderizar-cifrado.test.ts`. Lo que SÍ decide acá es el reparto en líneas:
 * mide el contenedor y le pide a `columnasPara` cuántas columnas entran, para
 * que la letra se parta sin encogerse del tamaño elegido.
 *
 * Dos cosas sostienen la alineación:
 *   1. Tipografía monoespaciada. En una proporcional esto no funcionaría.
 *   2. La línea de acordes se rellena con espacios hasta la columna que toca.
 *
 * Y el ajuste de línea: el cifrado se parte a las columnas que ENTRAN en el
 * ancho medido del contenedor, manteniendo la letra al tamaño pedido. La letra
 * nunca se encoge; el reflow lo hacen las columnas — así el preset de tamaño
 * se ve de verdad, también en un teléfono de 360 px.
 */

/**
 * Ancho de partida antes de medir. Es el ancho útil de un teléfono de 360 px
 * (360 − los 2×16 px de `px-4`), el caso más común. El observer lo corrige en
 * cuanto monta; esto solo evita que el primer render use la columna del
 * servidor sin dato.
 */
const ANCHO_INICIAL = 328

/**
 * Las herramientas que tocan el cifrado (2026-10-17), ya resueltas por la
 * página: qué prendió la persona, su cuerda y si puede marcar.
 */
export type HerramientasDelCifrado = {
  /** «Acordes en Do-Re-Mi». */
  latina: boolean
  /** «Quién canta cada estrofa». */
  quienCanta: boolean
  /** «Resaltar lo que canta mi cuerda». */
  resaltarMiCuerda: boolean
  /** La cuerda de su tesitura; null si no la cargó en «Mi perfil». */
  miCuerda: CuerdaDelCoro | null
  /**
   * Solo el director, y solo con «Quién canta» prendida. Lo usa la PÁGINA para
   * ofrecer el marcado al pie (2026-11-17); el cifrado ya NO dibuja selects:
   * solo el rótulo de lectura.
   */
  marcar: { cantoId: string } | null
}

/**
 * El color de la franja. Las cuatro cuerdas tienen su token (los mismos de
 * Ensayar); mujeres y hombres son sus dos cuerdas en degradé, para que se lea
 * que son dos. El nombre va escrito igual: el color solo no alcanza.
 */
const FRANJA: Record<QuienCanta, string> = {
  todos: 'var(--color-texto-tenue)',
  mujeres: 'linear-gradient(var(--color-soprano), var(--color-contralto))',
  hombres: 'linear-gradient(var(--color-tenor), var(--color-bajo))',
  solista: 'var(--color-acento)',
  soprano: 'var(--color-soprano)',
  contralto: 'var(--color-contralto)',
  tenor: 'var(--color-tenor)',
  bajo: 'var(--color-bajo)',
}

/** Las líneas en bloques: cada estrofa junta, y cada separador suelto. */
function enBloques(lineas: LineaCifrado[]): { estrofa: number; lineas: LineaCifrado[] }[] {
  const bloques: { estrofa: number; lineas: LineaCifrado[] }[] = []
  for (const l of lineas) {
    const ultimo = bloques.at(-1)
    if (l.estrofa >= 0 && ultimo && ultimo.estrofa === l.estrofa) ultimo.lineas.push(l)
    else bloques.push({ estrofa: l.estrofa, lineas: [l] })
  }
  return bloques
}

export default function Cifrado({
  cifrado,
  tamano = 16,
  mostrarAcordes = true,
  herramientas,
  tocables = true,
  columnas = 1,
  ajustar = false,
}: {
  cifrado: string
  tamano?: number
  /** H11 · en `false` el motor devuelve la letra sola: no hay acordes que pintar. */
  mostrarAcordes?: boolean
  herramientas?: HerramientasDelCifrado
  /**
   * Si la hoja de diagramas existe. En Fácil no hay hoja: un `<button>` ahí no
   * tendría efecto, así que el acorde se pinta como texto (2026-12-05).
   */
  tocables?: boolean
  /**
   * 2026-12-25 · Las columnas que eligió la persona. Dos se ven solo en
   * pantallas anchas (`lg:`) y en la hoja impresa; en el teléfono, una.
   */
  columnas?: Columnas
  /**
   * 2026-12-27 · «Ajustar al ancho»: quien nunca eligió tamaño. `tamano` pasa a
   * ser el techo y la letra se achica hasta que el verso más largo quepa, sin
   * bajar de 20 px (`tamanoAlAncho`).
   */
  ajustar?: boolean
}) {
  const contenedor = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(ANCHO_INICIAL)

  // El ancho real del contenedor manda el reflow. Se mide con ResizeObserver y
  // no con `100cqi` porque las columnas se deciden en JS (`partirAlAncho`), no
  // en CSS: hay que saber el ancho para cortar la letra, no solo para pintarla.
  useEffect(() => {
    const nodo = contenedor.current
    if (!nodo) return

    const observer = new ResizeObserver(([entrada]) => {
      setAncho(entrada.contentRect.width)
    })
    observer.observe(nodo)
    return () => observer.disconnect()
  }, [])

  // Al imprimir (2026-12-25) manda la hoja y no la pantalla: el verso se
  // vuelve a partir al ancho del papel y a su letra (`hoja-lectura.ts`).
  const imprimiendo = useImprimiendo()
  const pantallaAncha = usePantallaAncha()
  // En papel manda lo elegido (la hoja impresa es «ancha» siempre); en
  // pantalla, dos columnas solo desde 1024 px.
  const columnasVistas = imprimiendo ? columnas : columnasEnPantalla(columnas, pantallaAncha)
  // 2026-12-27 · En pantalla la letra es proporcional y se corta por palabra
  // (`versoEnPalabras`); la columna monoespaciada queda para la hoja impresa.
  const proporcional = !imprimiendo
  const [ajustado, setAjustado] = useState<number | null>(null)
  const tamanoVisto = proporcional && ajustar && ajustado ? ajustado : tamano

  // Mide el verso más largo al techo (en una fila sin cortes, fuera de la
  // vista) y calcula el tamaño que lo hace caber. Se vuelve a medir si cambia
  // el ancho, el cifrado o las columnas.
  const medidor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!proporcional || !ajustar) return
    const nodo = medidor.current
    if (!nodo) return
    let vivo = true
    const medir = () => {
      if (!vivo) return
      let masLargo = 0
      for (const verso of nodo.querySelectorAll<HTMLElement>('[data-verso]')) {
        masLargo = Math.max(masLargo, verso.scrollWidth)
      }
      const util = columnasVistas === 2 ? (ancho - SEPARACION_PANTALLA) / 2 : ancho
      setAjustado(tamanoAlAncho({ versoMasLargo: masLargo, anchoDisponible: util, techo: tamano }))
    }
    medir()
    // La fuente web puede llegar después: se mide otra vez cuando esté.
    document.fonts?.ready.then(medir)
    return () => {
      vivo = false
    }
  }, [proporcional, ajustar, ancho, tamano, cifrado, columnasVistas, mostrarAcordes, herramientas?.latina])

  const caracteres = columnasDelCifrado({
    ancho,
    tamano,
    columnas: columnasVistas,
    separacion: SEPARACION_PANTALLA,
    imprimiendo,
  })
  const { lineas, quienCanta } = renderizarCifrado(cifrado, {
    // En proporcional el verso llega entero: lo corta el navegador por palabra.
    ancho: proporcional ? undefined : caracteres,
    mostrarAcordes,
    latina: herramientas?.latina,
  })

  const verQuien = !!herramientas?.quienCanta
  const resaltar = !!herramientas?.resaltarMiCuerda

  function pintarLinea(linea: LineaCifrado, i: number) {
    if (linea.esSeparador) return <div key={i} className="h-4" aria-hidden />

    if (linea.esComentario) {
      return (
        <div key={i} data-comentario className="mt-3 italic text-texto-tenue">
          {linea.texto}
        </div>
      )
    }

    if (proporcional) return pintarVerso(linea, i)

    // La línea de acordes: relleno de espacios hasta cada columnaPintada, y
    // el acorde dentro de un <button> para poder tocarlo (H5).
    //
    // El relleno sigue siendo espacios literales bajo `white-space: pre`,
    // exactamente como el `padEnd` que había antes: la columna la sigue
    // decidiendo `columnaPintada`, que ya está probada. El botón no puede
    // cambiar la métrica — de eso se ocupa `.acorde-tocable` en globals.css.
    //
    // En Do-Re-Mi se ve `a.acorde` (latina) y el diagrama busca el americano.
    let cursor = 0

    return (
      // `data-linea-cifrado` y `data-columna` quedan como marcas de la línea y
      // de la columna real (el arrastre se fue al modo «Editar acordes»).
      <div key={i} data-linea-cifrado>
        {linea.acordes.length > 0 && (
          <div data-linea-acordes className="whitespace-pre font-semibold text-acorde">
            {linea.acordes.map((a, j) => {
              const relleno = ' '.repeat(Math.max(0, a.columnaPintada - cursor))
              cursor = a.columnaPintada + a.acorde.length
              return (
                <span key={j}>
                  {relleno}
                  {tocables ? (
                    <button
                      type="button"
                      data-acorde={a.americano ?? a.acorde}
                      data-indice={a.indice}
                      data-columna={a.columna}
                      className="acorde-tocable"
                    >
                      {a.acorde}
                    </button>
                  ) : (
                    <span>{a.acorde}</span>
                  )}
                </span>
              )
            })}
          </div>
        )}
        <div data-letra className="whitespace-pre text-texto">{linea.texto || ' '}</div>
      </div>
    )
  }

  /**
   * El verso en palabras (2026-12-27): cada pieza es el acorde arriba y su
   * trozo de letra abajo. Las palabras no se parten; el verso se corta entre
   * ellas y el acorde viaja con su sílaba.
   */
  function pintarVerso(linea: LineaCifrado, i: number) {
    const conAcordes = linea.acordes.length > 0
    if (!conAcordes) {
      return (
        <div key={i} data-linea-cifrado data-verso className="verso">
          <span data-letra className="text-texto">{linea.texto.trim() || ' '}</span>
        </div>
      )
    }
    const palabras = versoEnPalabras(linea)
    // ¿La pieza que sigue (en el verso entero) trae acorde? Si no, el acorde de
    // esta puede asomarse sobre la letra de al lado sin estirar la palabra:
    // «recor[Em7]rido» no se abre en «recor  rido».
    const planas = palabras.flatMap((p) => p.piezas)
    const ocupaAncho = (pieza: (typeof planas)[number]) => {
      if (!pieza.acorde) return false
      if (pieza.texto === '') return true
      const siguiente = planas[planas.indexOf(pieza) + 1]
      return !!siguiente?.acorde
    }
    return (
      <div key={i} data-linea-cifrado data-verso data-largo={linea.texto.length} className="verso con-acordes">
        {palabras.map((palabra, p) => (
          <span key={p}>
            {p > 0 && ' '}
            <span className="palabra">
              {palabra.piezas.map((pieza, k) => (
                <span key={k} className="pieza">
                  <span
                    data-linea-acordes
                    className={`pieza-acorde ${pieza.acorde ? (ocupaAncho(pieza) ? 'con-acorde' : 'con-acorde libre') : ''}`}
                  >
                    {pieza.acorde ? (
                      tocables ? (
                        <button
                          type="button"
                          data-acorde={pieza.acorde.americano ?? pieza.acorde.acorde}
                          data-indice={pieza.acorde.indice}
                          data-columna={pieza.acorde.columna}
                          className="acorde-tocable"
                        >
                          {pieza.acorde.acorde}
                        </button>
                      ) : (
                        <span>{pieza.acorde.acorde}</span>
                      )
                    ) : (
                      // Sin acorde: un espacio de ancho cero sostiene el alto.
                      '\u200b'
                    )}
                  </span>
                  {/* `data-desde`: la columna del verso donde empieza esta letra.
                      El arrastre del director la usa para saber a qué columna
                      cae el acorde cuando lo suelta sobre una letra. */}
                  <span data-letra data-desde={pieza.desde} className="pieza-letra">
                    {pieza.texto || ' '}
                  </span>
                </span>
              ))}
            </span>
          </span>
        ))}
      </div>
    )
  }

  // El `container-type` va en el PADRE y es el nodo que se mide: las columnas
  // salen de su ancho, y el hijo solo pinta. La letra queda al px pedido: si no
  // entra, `columnasPara` devuelve menos columnas y la letra se parte.
  return (
    <div ref={contenedor} style={{ containerType: 'inline-size' }}>
      {/* Dos columnas (2026-12-25): CSS multicolumna con los mismos cortes que
          mide JS — `lg:` en pantalla y `print:` en papel. Cada estrofa es
          `break-inside: avoid` y no se parte entre columnas. */}
      <div
        className={
          columnas === 2
            ? `cifrado ${proporcional ? 'cifrado-prop' : ''} lg:columns-2 lg:gap-x-8 print:columns-2 print:gap-x-6`
            : `cifrado ${proporcional ? 'cifrado-prop' : ''}`
        }
        style={{ fontSize: `${tamanoVisto}px` }}
        aria-label="Cifrado del canto"
      >
        {enBloques(lineas).map((bloque, b) => {
          if (bloque.estrofa < 0) return bloque.lineas.map((l, i) => pintarLinea(l, b * 1000 + i))

          const canta = quienCanta[bloque.estrofa] ?? null
          const atenuada = resaltar && atenuarParaMiCuerda(canta, herramientas?.miCuerda ?? null)
          // De solo lectura (2026-11-17): el marcado del director vive al pie
          // de la ficha; acá no se planifica encima del cifrado.
          const rotulo = verQuien && canta ? (
            <span className="font-bold">{nombreDeQuienCanta(canta)}</span>
          ) : null

          return (
            // La franja va en el margen de la página (los 16 px de `px-4`), no
            // dentro del cifrado: así no le quita columnas a la letra.
            <div
              key={b}
              // `estrofa-cifrado`: la estrofa no se parte entre hojas impresas
              // ni entre columnas (`break-inside: avoid`, globals.css).
              className={`estrofa-cifrado relative transition-opacity ${atenuada ? 'opacity-45' : ''}`}
            >
              {verQuien && canta && (
                <span
                  aria-hidden
                  className="absolute top-0.5 bottom-0.5 -left-2.5 w-[3px] rounded-full"
                  style={{ background: FRANJA[canta] }}
                />
              )}
              {rotulo && <div className="mb-1 font-interfaz text-sm text-texto-tenue">{rotulo}</div>}
              {bloque.lineas.map((l, i) => pintarLinea(l, b * 1000 + i))}
            </div>
          )
        })}
      </div>
      {proporcional && ajustar && (
        // El medidor: los mismos versos al techo y sin cortes, fuera de la
        // vista y del lector de pantalla. Solo sirve para saber cuánto miden.
        <div
          ref={medidor}
          aria-hidden
          inert
          className="cifrado cifrado-prop cifrado-medidor"
          style={{ fontSize: `${tamano}px` }}
        >
          {lineas.map((l, i) =>
            l.esSeparador || l.esComentario ? null : pintarVerso(l, i)
          )}
        </div>
      )}
    </div>
  )
}
