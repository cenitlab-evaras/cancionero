import Link from 'next/link'
import type { CSSProperties, ReactNode, Ref } from 'react'
import { MarcaPartitura, MarcaRepetida, MarcaSolistas } from '@/app/componentes/marcas'
import Deslizable, { type ResultadoAccion } from '@/app/componentes/deslizable'
import { CasillaSeleccion } from './seleccion'
import MarcoGestos, { CorazonFila, type GestosDeFila } from './marco-gestos'

/**
 * Una fila del repertorio: el título que abre el canto y sus marcas.
 *
 * Sin hooks a propósito: la dibuja el servidor para el miembro (lista quieta)
 * y la isla del director (`repertorio-ordenable.tsx`) para arrastrarla. Así el
 * marcado de la fila vive en un solo lugar y las dos listas no se separan.
 */

/** Lo que la fila necesita saber de un canto, ya calculado al leer. */
export type DatosFila = {
  id: string
  titulo: string
  /** H10 · el estado del canto; ya no se pinta en la fila (2026-12-27). */
  enEnsayo: boolean
  /** Si es favorita de quien mira: un corazón junto al título (2026-12-27). */
  favorita: boolean
  /** Cuántas veces está la misma canción cargada; nulo si una sola. */
  repetida: number | null
  /** H23 · si tiene partitura para ensayar, y si trae estrofas de solista. */
  partitura: { solistas: boolean } | null
  /** Cuántas veces se cantó en misas pasadas: la regleta del dueño (2026-11-20). */
  veces: number  /** 0–100: `veces` contra la canción más cantada del coro. */
  intensidad: number
  autor: string | null
  /** La tonalidad original, para la meta de la fila (Escenario, 2026-12-18). */
  tono: string | null
}

export default function FilaCanto({
  canto,
  asa,
  ref,
  style,
  className = '',
  como = 'li',
  deslizar,
  gestos,
  seleccionable,
  volverA,
}: {
  canto: DatosFila
  /**
   * 2026-12-25 · La lista exacta a la que vuelve el ← de la lectura, con el
   * ancla de esta fila (`#fila-<momento>-<id>`). Sin esto, el ← va a la casa.
   */
  volverA?: { lista: string; ancla: string }
  /** El asa de arrastre del director, a la derecha. */
  asa?: ReactNode
  ref?: Ref<HTMLLIElement & HTMLDivElement>
  style?: CSSProperties
  className?: string
  /** `div` cuando se dibuja fuera de la lista (la fila levantada al arrastrar). */
  como?: 'li' | 'div'
  /**
   * Solo el director: deslizar a la izquierda descubre una acción (archivar,
   * 2026-10-17). Sin esto la fila es la de siempre.
   */
  deslizar?: { texto: string; alConfirmar: () => Promise<ResultadoAccion>; alTerminar?: () => void }
  /**
   * Los gestos de la fila (configurables por persona desde el 2026-12-27): qué
   * descubre deslizar a cada lado. Con esto la fila además reconoce la presión
   * larga (favorita) dentro de `GestosDeLista`. Sin esto, la fila de siempre.
   */
  gestos?: GestosDeFila
  /** Modo «Seleccionar»: la casilla aparece cuando el modo está encendido. */
  seleccionable?: boolean
}) {
  const Elemento = como
  const enMarco = !deslizar && Boolean(gestos)
  const contenido = (
    <>
        {seleccionable && <CasillaSeleccion id={canto.id} etiqueta={canto.titulo} />}
        <Link
          href={
            volverA
              ? `/repertorio/${canto.id}?desde=repertorio&volver=${encodeURIComponent(`${volverA.lista}#${volverA.ancla}`)}`
              : `/repertorio/${canto.id}`
          }
          className="tactil group -mx-2 flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-2.5 hover:bg-superficie"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-[16px] leading-tight font-semibold">{canto.titulo}</span>
              {/* 2026-12-27 · El dueño: «un punto o algo para que se sepa que se
                  ha cantado». Más firme cuanto más se cantó (contra el más
                  cantado del coro); el número va en el nombre accesible y al
                  pasar el cursor, y el detalle en la ficha (historial). Neutro:
                  el color cálido es solo de los acordes. */}
              {canto.veces > 0 && (
                <span
                  role="img"
                  aria-label={canto.veces === 1 ? 'cantada 1 vez' : `cantada ${canto.veces} veces`}
                  title={canto.veces === 1 ? 'Cantada 1 vez' : `Cantada ${canto.veces} veces`}
                  className="size-1.5 shrink-0 rounded-full bg-texto"
                  style={{ opacity: 0.3 + (0.7 * canto.intensidad) / 100 }}
                />
              )}
              {/* Dentro del marco el corazón siempre existe y lo muestra el
                  `data-favorita`: la presión larga lo prende al instante. */}
              {(canto.favorita || enMarco) && <CorazonFila visible={canto.favorita} />}
            </span>
            {/* La fila es solo el título (el dueño): sin el tono (2026-12-24, «es
                innecesario»), sin el autor ni el «cantada N veces» escrito
                (2026-12-27; queda el punto). Todo eso se ve al abrir el canto. */}
          </span>
          {canto.repetida && <MarcaRepetida veces={canto.repetida} className="text-peligro" />}
        </Link>
        {/* Las marcas que abren algo son enlaces propios: la P y el micrófono
            llevan a ensayar (el dueño, 2026-10-17). */}
        {canto.partitura && (
          <Link
            href={`/repertorio/${canto.id}/ensayar`}
            aria-label={`Ensayar ${canto.titulo} con la partitura`}
            className="tactil inline-flex min-w-11 shrink-0 items-center justify-center rounded-lg px-1 text-texto-tenue hover:text-texto"
          >
            <MarcaPartitura />
          </Link>
        )}
        {canto.partitura?.solistas && (
          <Link
            href={`/repertorio/${canto.id}/ensayar`}
            aria-label={`Ensayar las estrofas de solista de ${canto.titulo}`}
            className="tactil inline-flex min-w-11 shrink-0 items-center justify-center rounded-lg px-1 text-texto-tenue hover:text-texto"
          >
            <MarcaSolistas />
          </Link>
        )}
        {asa}
    </>
  )
  return (
    <Elemento
      ref={ref}
      style={style}
      id={volverA?.ancla}
      className={`relative scroll-mt-56 border-b border-borde last:border-b-0 ${deslizar || enMarco ? '' : 'flex items-center gap-1'} ${className}`}
    >
      {/* Sin la banda de «en ensayo» (el dueño, 2026-12-27: «no la necesitamos,
          solo el corazón si es favorita»). */}
      {deslizar ? (
        // `pl-2` devuelve el margen negativo del enlace, que el recorte del
        // deslizable cortaría.
        <Deslizable {...deslizar} className="flex items-center gap-1 pl-2">
          {contenido}
        </Deslizable>
      ) : enMarco && gestos ? (
        // Los gestos los maneja UN controlador por lista (GestosDeLista). La
        // fila solo pinta sus botones detrás; sin isla de cliente por fila.
        <MarcoGestos canto={canto} gestos={gestos} className="pl-2">
          {contenido}
        </MarcoGestos>
      ) : (
        contenido
      )}
    </Elemento>
  )
}
