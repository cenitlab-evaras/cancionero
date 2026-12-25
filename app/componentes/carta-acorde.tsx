import type { DigitacionResuelta } from '@/lib/motores/buscar-digitacion'
import DiagramaAcorde from './diagrama-acorde'
import PosicionesCarta from './posiciones-carta'

/**
 * Una carta de la tira de diagramas: el nombre, el dibujo y las cuerdas escritas.
 *
 * Server Component. El SVG se arma acá y viaja pintado; el navegador no dibuja
 * nada (PRD decisión 4).
 *
 * `x32010` va escrito debajo a propósito: es la notación que un guitarrista lee
 * en voz alta, y sirve cuando el diagrama queda chico o la vista no acompaña.
 * Por eso va en `text-sm` y no en los 10 px de antes: si es para cuando la vista
 * no acompaña, tiene que poder leerse (rediseño 2026-10-17). En 84 px caben las
 * seis cuerdas a 14 px de la monoespaciada.
 *
 * Con varias posiciones (chords-db, 2026-12-25) se ve la primera y tocar la
 * carta pasa a la siguiente; el gesto vive en `PosicionesCarta`.
 */
export default function CartaAcorde({
  nombre,
  digitaciones,
}: {
  nombre: string
  /** Todas las posiciones, la recomendada primero (chords-db, 2026-12-25). */
  digitaciones: DigitacionResuelta[]
}) {
  const cabeza = (
    <span className="font-cifrado text-sm leading-none font-bold text-acorde">{nombre}</span>
  )

  if (digitaciones.length === 0) {
    return (
      <div className="flex w-[84px] shrink-0 flex-col items-center gap-1 rounded-lg border border-dashed border-borde px-1 pt-2 pb-1">
        {cabeza}
        {/* §14: el acorde sin digitación conocida dice su motivo y el resto de la
            barra sigue andando. No es un error del motor: es un hueco declarado.
            El nombre ya está arriba de la carta, así que acá no se repite: a
            14 px, «sin digitación para «F#m7b5»» no cabía en 84 px. El alto es
            el del dibujo, las cuerdas escritas y la fila del contador
            (76 + 4 + 14 + 4 + 16), para que esta carta mida lo mismo que sus
            vecinas. */}
        <span className="flex h-[114px] items-center px-1 text-center text-sm leading-snug text-balance text-texto-tenue">
          Sin diagrama
        </span>
      </div>
    )
  }

  // Todas las posiciones se dibujan ACÁ, en el servidor. El cliente solo elige
  // cuál se ve.
  const vistas = digitaciones.map((d, i) => (
    <span key={i} className="flex flex-col items-center gap-1">
      <DiagramaAcorde digitacion={d} />
      {/* Con un traste de dos cifras la notación lleva guiones (`8-10-10-9-8-8`):
          baja a 10 px para que quepa en los 84 px de la carta. */}
      <span
        className={`font-cifrado leading-none text-texto-tenue ${
          d.cuerdas.length > 6 ? 'h-[14px] text-[10px] leading-[14px]' : 'text-sm'
        }`}
      >
        {d.cuerdas}
      </span>
    </span>
  ))

  return <PosicionesCarta nombre={nombre} vistas={vistas} cabeza={cabeza} />
}
