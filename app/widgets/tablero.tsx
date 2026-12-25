import type { SesionCantoral } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { widgetsDelCoro, fuentesParaWidgets } from '@/lib/datos/widgets'
import { hoyISO } from '@/lib/datos/historial'
import { pintarWidget } from '@/lib/motores/widget-datos'
import NuevoWidget from './nuevo-widget'
import AccionesWidget, { QuitarWidget } from './acciones-widget'
import VistaWidget from './vista-widget'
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
    ? await fuentesParaWidgets(sesion.coroActivo.id, widgets.map((w) => w.receta), sesion.usuarioId).catch(() => null)
    : null
  const hoy = hoyISO()

  return (
    <section className="mt-7">
      <OrdenWidgets
        coroId={sesion.coroActivo.id}
        pie={<NuevoWidget dirige={puede(sesion.sujeto, 'editar_misa')} />}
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
