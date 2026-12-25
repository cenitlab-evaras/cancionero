import Link from 'next/link'
import type { Pintado } from '@/lib/motores/widget-datos'
import VistaLecturas from './vista-lecturas'
import VistaInscripcion from './vista-inscripcion'
import { IconoReproducir } from '@/app/componentes/iconos'

/**
 * Cómo se ve un widget, igual en Hoy y en la vista previa de «+ Widget».
 * Sin estado propio: lo interactivo (anotarse) es su propia isla.
 */
export default function VistaWidget({ vista }: { vista: Pintado }) {
  if (vista.forma === 'lecturas') return <VistaLecturas partes={vista.partes} fuente={vista.fuente} />
  if (vista.forma === 'inscripcion') return <VistaInscripcion misas={vista.misas} />
  if (vista.forma === 'numero') {
    return (
      <p className="mt-2">
        <span className="titulo-libro text-[32px] leading-none text-texto">{vista.valor}</span>{' '}
        <span className="text-[14px] text-texto-tenue">{vista.leyenda}</span>
      </p>
    )
  }
  if (vista.forma === 'playlist') {
    if (!vista.misa) return <p className="mt-2 text-[14px] text-texto-tenue">No hay una celebración por delante.</p>
    if (vista.filas.length === 0) {
      return (
        <p className="mt-2 text-[14px] text-texto-tenue">
          {vista.misa.nombre} todavía no tiene cantos.
        </p>
      )
    }
    return (
      <div className="mt-1">
        <p className="text-[13px] text-texto-tenue">
          {vista.misa.nombre}
          {vista.misa.fecha ? ` · ${vista.misa.fecha}` : ''}
        </p>
        <ol className="mt-1">
          {vista.filas.map((f, i) => (
            <li key={f.id} className="border-b border-borde last:border-b-0">
              <Link href={f.href} className="tactil flex items-center gap-3 py-2 text-[15px]">
                <span className="w-5 shrink-0 text-right text-[13px] text-texto-tenue">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-texto">{f.texto}</span>
                  <span className="block text-[12px] text-texto-tenue">{f.detalle}</span>
                </span>
                <IconoReproducir tamano={14} className="shrink-0 text-acento" />
              </Link>
            </li>
          ))}
        </ol>
      </div>
    )
  }
  if (vista.forma === 'escena') {
    if (vista.grupos.length === 0) {
      return (
        <p className="mt-2 text-[14px] text-texto-tenue">
          Todavía no hay cantos marcados para {vista.celebracion === 'bautizo' ? 'bautizo' : 'matrimonio'}. Se
          sugieren desde la lectura de cada canto.
        </p>
      )
    }
    return (
      <div className="mt-1">
        {vista.grupos.map((g) => (
          <section key={g.momento} className="mt-2 first:mt-1">
            <h3 className="text-[12px] font-bold tracking-wide text-texto-tenue uppercase">{g.momento}</h3>
            <ul>
              {g.filas.map((f) => (
                <li key={f.id} className="border-b border-borde last:border-b-0">
                  <Link href={f.href} className="tactil flex items-center py-2 text-[15px]">
                    <span className="min-w-0 flex-1 truncate text-texto">{f.texto}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    )
  }
  if (vista.filas.length === 0) return <p className="mt-2 text-[14px] text-texto-tenue">Nada por ahora.</p>
  return (
    <ol className="mt-2">
      {vista.filas.map((f, i) => (
        <li key={f.id} className="border-b border-borde last:border-b-0">
          <Link href={f.href} className="tactil flex items-center gap-3 py-2 text-[15px]">
            {vista.forma === 'ranking' && (
              <span className="w-5 shrink-0 text-right font-bold text-acento">{i + 1}</span>
            )}
            <span className="min-w-0 flex-1 truncate text-texto">{f.texto}</span>
            {f.detalle && <span className="shrink-0 text-[13px] text-texto-tenue">{f.detalle}</span>}
          </Link>
        </li>
      ))}
    </ol>
  )
}
