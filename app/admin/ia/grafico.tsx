import type { Barra } from '@/lib/motores/gasto-ia'
import { formatearUsd } from '@/lib/motores/costo-ia'

/**
 * Barras del gasto con la línea del tope (2026-12-25). HTML y CSS, sin
 * librería: una sola serie, así que un solo color (el halo); una barra que pasa
 * la línea se pinta en peligro y lo dice en su rótulo, no solo con el color.
 * El detalle de cada barra sale al pasar el mouse, y la tabla de abajo da lo
 * mismo para quien no ve el gráfico o lo mira en el teléfono.
 */
export default function Grafico({
  barras,
  tope,
  titulo,
}: {
  barras: Barra[]
  tope: { valor: number; etiqueta: string } | null
  titulo: string
}) {
  const maxBarra = Math.max(0, ...barras.map((b) => b.costoUsd))
  const techo = Math.max(maxBarra, tope?.valor ?? 0) * 1.12 || 1
  const pct = (v: number) => `${Math.min(100, (v / techo) * 100)}%`
  const cada = Math.max(1, Math.ceil(barras.length / 8))
  const total = barras.reduce((s, b) => s + b.costoUsd, 0)
  const conGasto = barras.filter((b) => b.pedidos > 0)

  return (
    <figure className="mt-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="font-semibold">{titulo}</span>
        <span className="text-sm text-texto-tenue tabular-nums">Total {formatearUsd(total)}</span>
      </figcaption>

      <div
        role="img"
        aria-label={`${titulo}: ${formatearUsd(total)} en ${conGasto.length} ${conGasto.length === 1 ? 'tramo' : 'tramos'} con gasto${
          tope ? `. ${tope.etiqueta}: ${formatearUsd(tope.valor)}` : ''
        }. El detalle está en la tabla de abajo.`}
        className="relative mt-3 h-44 border-b border-borde-fuerte sm:h-56"
      >
        {/* Grilla recesiva: la mitad del techo. */}
        <div aria-hidden className="absolute inset-x-0 border-t border-dashed border-borde" style={{ bottom: '50%' }} />

        <ol aria-hidden className="absolute inset-0 flex items-end gap-[2px]">
          {barras.map((b) => {
            const sobre = tope !== null && b.costoUsd > tope.valor
            return (
              <li key={b.clave} className="group relative flex h-full min-w-0 flex-1 items-end">
                <span
                  className={`block w-full rounded-t-[4px] ${sobre ? 'bg-peligro' : 'bg-acento'} ${
                    b.costoUsd > 0 ? 'min-h-[2px]' : ''
                  } group-hover:brightness-110`}
                  style={{ height: b.costoUsd > 0 ? pct(b.costoUsd) : '0' }}
                />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-lg border border-borde-fuerte bg-superficie-alta px-2 py-1 text-[12px] whitespace-nowrap text-texto shadow group-hover:block">
                  <span className="font-semibold">{b.etiqueta}</span> · {formatearUsd(b.costoUsd)} ·{' '}
                  {b.pedidos} {b.pedidos === 1 ? 'pedido' : 'pedidos'}
                  {sobre ? ' · sobre el tope' : ''}
                </span>
              </li>
            )
          })}
        </ol>

        {tope && tope.valor <= techo && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0" style={{ bottom: pct(tope.valor) }}>
            <div className="border-t-2 border-dashed border-texto" />
            <span className="absolute right-0 bottom-1 rounded bg-fondo/85 px-1 text-[12px] font-semibold text-texto tabular-nums">
              {tope.etiqueta} {formatearUsd(tope.valor)}
            </span>
          </div>
        )}
      </div>

      <div aria-hidden className="mt-1 flex gap-[2px] text-[11px] text-texto-tenue tabular-nums">
        {barras.map((b, i) => (
          <span key={b.clave} className="min-w-0 flex-1 overflow-visible text-center whitespace-nowrap">
            {i % cada === 0 ? b.etiqueta : ''}
          </span>
        ))}
      </div>

      <details className="mt-3 text-sm">
        <summary className="tactil inline-flex min-h-11 cursor-pointer items-center text-acento underline underline-offset-2">
          Ver como tabla
        </summary>
        {conGasto.length === 0 ? (
          <p className="mt-1 text-texto-tenue">No hubo gasto en este período.</p>
        ) : (
          <table className="mt-1 w-full text-left tabular-nums">
            <thead className="text-texto-tenue">
              <tr>
                <th className="py-1 font-normal">Tramo</th>
                <th className="py-1 text-right font-normal">Pedidos</th>
                <th className="py-1 text-right font-normal">Gasto</th>
              </tr>
            </thead>
            <tbody>
              {conGasto.map((b) => (
                <tr key={b.clave} className="border-t border-borde">
                  <td className="py-1">{b.etiqueta}</td>
                  <td className="py-1 text-right">{b.pedidos}</td>
                  <td className="py-1 text-right">
                    {formatearUsd(b.costoUsd)}
                    {tope !== null && b.costoUsd > tope.valor ? ' (sobre el tope)' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </figure>
  )
}
