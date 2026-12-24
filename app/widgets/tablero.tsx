import Link from 'next/link'
import type { SesionCantoral } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { widgetsDelCoro, fuentesParaWidgets } from '@/lib/datos/widgets'
import { hoyISO } from '@/lib/datos/historial'
import { pintarWidget, type Pintado } from '@/lib/motores/widget-datos'
import NuevoWidget from './nuevo-widget'
import AccionesWidget, { QuitarWidget } from './acciones-widget'
import VistaLecturas from './vista-lecturas'
import WidgetPlegable from './widget-plegable'
import OrdenWidgets from './orden-widgets'

/**
 * «Tus widgets» en Hoy (2026-12-24). Los guardados se pintan sin IA; si algo
 * falla al leer, la sección se degrada sin tumbar la portada.
 */
export default async function TableroWidgets({ sesion }: { sesion: SesionCantoral }) {
  if (!sesion.coroActivo || !puede(sesion.sujeto, 'armar_widget')) return null
  const puedeCompartir = puede(sesion.sujeto, 'compartir_widget')

  const widgets = await widgetsDelCoro(sesion.coroActivo.id, sesion.usuarioId).catch(() => [])
  const datos = widgets.length
    ? await fuentesParaWidgets(sesion.coroActivo.id, widgets.map((w) => w.receta)).catch(() => null)
    : null
  const hoy = hoyISO()

  return (
    <section className="mt-7">
      <OrdenWidgets
        coroId={sesion.coroActivo.id}
        pie={<NuevoWidget />}
        items={
          datos
            ? widgets.map((w) => ({
                id: w.id,
                titulo: w.receta.nombre,
                nodo: (
                  <WidgetPlegable
                    id={w.id}
                    titulo={w.receta.nombre}
                    detalle={w.compartido ? (w.propio ? 'Compartido con el coro' : 'Del director') : null}
                    esquina={w.propio ? <QuitarWidget id={w.id} titulo={w.receta.nombre} /> : null}
                  >
                    <VistaWidget vista={pintarWidget(w.receta, datos, hoy)} />
                    {w.propio && puedeCompartir && (
                      <AccionesWidget id={w.id} compartido={w.compartido} puedeCompartir={puedeCompartir} />
                    )}
                  </WidgetPlegable>
                ),
              }))
            : []
        }
      />
    </section>
  )
}

export function VistaWidget({ vista }: { vista: Pintado }) {
  if (vista.forma === 'lecturas') return <VistaLecturas partes={vista.partes} fuente={vista.fuente} />
  if (vista.forma === 'numero') {
    return (
      <p className="mt-2">
        <span className="titulo-libro text-[32px] leading-none text-texto">{vista.valor}</span>{' '}
        <span className="text-[14px] text-texto-tenue">{vista.leyenda}</span>
      </p>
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
