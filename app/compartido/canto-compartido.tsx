import Cifrado from '@/app/componentes/cifrado'
import { transponer, transponerAcorde } from '@/lib/motores/transponer'
import { semitonosQueSeTocan, textoCejilla, tonoQueSeToca } from '@/lib/motores/cejilla'

/**
 * Un canto compartido por enlace público (2026-12-27): título, autor, el tono
 * y el cifrado con sus acordes, igual que lo lee el coro. Sin diagramas ni
 * barra de lectura: es para leer, no para ajustar.
 *
 * Los acordes van como se TOCAN (con la cejilla descontada) y el tono que se
 * dice es el que SUENA, igual que en la app.
 */
export default function CantoCompartido({
  titulo,
  autor,
  tonalidad,
  cejilla,
  cifrado,
  transposicion = 0,
  nivel = 'h1',
}: {
  titulo: string
  autor?: string | null
  tonalidad: string | null
  cejilla: number | null
  cifrado: string
  transposicion?: number
  nivel?: 'h1' | 'h2'
}) {
  const c = cejilla ?? 0
  const suena = tonalidad ? transponerAcorde(tonalidad, transposicion) : null
  const cifradoQueSeToca = transponer(cifrado, semitonosQueSeTocan(transposicion, c))
  const cejillaTexto = textoCejilla({ cejilla: c, tocas: suena ? tonoQueSeToca(suena, c) : null, suena })
  const Titulo = nivel

  return (
    <article>
      <Titulo
        className={
          nivel === 'h1'
            ? 'titulo-libro text-[2rem] leading-tight text-balance break-words'
            : 'text-[1.375rem] leading-tight font-bold text-balance break-words text-texto'
        }
      >
        {titulo}
      </Titulo>
      <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-texto-tenue">
        {autor && <span>{autor}</span>}
        {suena && (
          <span>
            Tono <span className="font-cifrado text-acorde">{suena}</span>
          </span>
        )}
        {cejillaTexto && <span>{cejillaTexto}</span>}
      </p>
      <div className="mt-4">
        <Cifrado cifrado={cifradoQueSeToca} tamano={22} ajustar tocables={false} />
      </div>
    </article>
  )
}
