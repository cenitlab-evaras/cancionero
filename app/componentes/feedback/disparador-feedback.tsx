'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PointerEvent as EventoPuntero,
  type MouseEvent as EventoClic,
  type ReactNode,
} from 'react'
import { capturarPantalla, contextoDeLaPantalla } from '@/lib/captura-pantalla'
import type { Contexto } from '@/lib/motores/feedback'
import { cuantosQuedanHoy } from '@/app/feedback/acciones'
import { clasesBotonIcono } from '../boton-icono'
import { IconoComentario, IconoListo } from '../iconos'
import HojaFeedback from './hoja-feedback'

/**
 * El disparador de los comentarios con captura (2026-12-22,
 * docs/superpowers/specs/2026-12-22-feedback-design.md §Experiencia).
 *
 * Un solo proveedor en el layout. `abrirFeedback()` hace, en este orden:
 *
 *   1. Avisa a los menús y paneles abiertos que se cierren (evento
 *      `EVENTO_CERRAR`). Si había uno a la vista, espera 180 ms a que se vaya.
 *   2. Fotografía la pantalla (`capturarPantalla`, que nunca lanza) y lee su
 *      contexto. Todavía no hay hoja, ni velo, ni bloqueo del scroll: la foto
 *      sale con lo que la persona estaba viendo.
 *   3. Recién entonces abre la hoja.
 *
 * Los disparadores lo llaman en `pointerdown` —antes de que el dedo se levante
 * y el navegador pinte cualquier otra cosa— y también en `click`, para el
 * teclado. La segunda llamada no hace nada: hay una sola apertura a la vez.
 */

/** Los menús y paneles lo escuchan para cerrarse antes de la foto. */
export const EVENTO_CERRAR = 'cancionero:feedback-cerrar'
/** Lo que tarda un menú o el panel de lectura en irse de la pantalla. */
const ESPERA_CIERRE = 180
const DURACION_AVISO = 6000
/** Lo que se considera «algo abierto encima» al momento de capturar. */
const ABIERTOS = '[role="menu"], [data-panel-lectura][aria-hidden="false"], [data-hoja-ensayo]'

type Apertura = {
  captura: File | null
  capturaUrl: string | null
  contexto: Contexto
  ruta: string
  quedan: number | null
}

type Opciones = {
  /** A dónde vuelve el foco al cerrar la hoja (el disparador, o su dueño si se desmonta). */
  volverA?: HTMLElement | null
}

type Abrir = (opciones?: Opciones) => void

const ContextoFeedback = createContext<Abrir | null>(null)

function esperar(ms: number) {
  return new Promise<void>((resolver) => setTimeout(resolver, ms))
}

export function useAbrirFeedback(): Abrir {
  const abrir = useContext(ContextoFeedback)
  // Sin proveedor (no debería pasar: vive en el layout) el disparador no hace nada.
  return abrir ?? (() => {})
}

/** Cuánto se espera el `click` que sigue a un `pointerdown` de disparador. */
const VENTANA_CLIC = 1000

/**
 * Se traga el próximo `click` de la página. En `pointerdown` el menú (o el
 * panel) se cierra antes de que el dedo se levante, así que el `click` de ese
 * mismo toque caía en lo que había DEBAJO del menú —en Cantar, el botón
 * «Todas»—, y la foto salía de otra pantalla. Lo mismo con los velos que
 * cierran en `pointerdown`: sin esto, tocar el avatar para cerrar el menú lo
 * volvía a abrir. Se escucha en la fase de captura de `window`, antes que React.
 */
export function tragarElClicQueSigue() {
  const tragar = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    soltar()
  }
  const soltar = () => {
    window.removeEventListener('click', tragar, true)
    clearTimeout(reloj)
  }
  window.addEventListener('click', tragar, true)
  const reloj = setTimeout(soltar, VENTANA_CLIC)
}

/**
 * Los manejadores de un disparador: `pointerdown` para capturar antes que
 * nada, `click` para el teclado (Enter / Espacio no generan `pointerdown`).
 */
export function useDisparadorFeedback(volverA?: () => HTMLElement | null) {
  const abrir = useAbrirFeedback()
  return {
    onPointerDown: (e: EventoPuntero<HTMLElement>) => {
      if (e.button !== 0) return
      tragarElClicQueSigue()
      abrir({ volverA: volverA?.() ?? e.currentTarget })
    },
    onClick: (e: EventoClic<HTMLElement>) => {
      abrir({ volverA: volverA?.() ?? e.currentTarget })
    },
  }
}

export function ProveedorFeedback({ children }: { children: ReactNode }) {
  const [apertura, setApertura] = useState<Apertura | null>(null)
  const [aviso, setAviso] = useState(0)
  const [avisoRetenido, setAvisoRetenido] = useState(false)
  const ocupado = useRef(false)
  const volverA = useRef<HTMLElement | null>(null)

  const abrirFeedback = useCallback<Abrir>((opciones = {}) => {
    if (ocupado.current) return
    ocupado.current = true
    volverA.current =
      opciones.volverA ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    setAviso(0)

    void (async () => {
      try {
        const habiaAlgoAbierto = document.querySelector(ABIERTOS) !== null
        window.dispatchEvent(new Event(EVENTO_CERRAR))
        if (habiaAlgoAbierto) await esperar(ESPERA_CIERRE)

        const contexto = contextoDeLaPantalla()
        const ruta = window.location.pathname + window.location.search
        // La foto primero y sola en la pantalla; el cupo del día se pregunta en
        // paralelo. Sin red, el cupo queda «no se sabe» y la hoja abre igual.
        const [captura, quedan] = await Promise.all([
          capturarPantalla(),
          cuantosQuedanHoy().catch(() => null),
        ])
        setApertura({
          captura,
          capturaUrl: captura ? URL.createObjectURL(captura) : null,
          contexto,
          ruta,
          quedan,
        })
      } catch {
        // Nada de esto debería lanzar; si lo hace, el disparador queda libre.
        ocupado.current = false
      }
    })()
  }, [])

  const cerrar = useCallback(
    (enviado: boolean) => {
      if (apertura?.capturaUrl) URL.revokeObjectURL(apertura.capturaUrl)
      setApertura(null)
      ocupado.current = false
      if (enviado) {
        // Un aviso nuevo arranca su reloj, aunque el anterior quedara retenido.
        setAvisoRetenido(false)
        setAviso((n) => n + 1)
      }
      // El foco vuelve a quien abrió la hoja (si sigue en la página).
      const destino = volverA.current
      volverA.current = null
      requestAnimationFrame(() => {
        if (destino?.isConnected) destino.focus({ preventScroll: true })
      })
    },
    [apertura],
  )

  // El aviso de «Enviado» dura 6 s, salvo mientras se lo toca o tiene el foco.
  useEffect(() => {
    if (!aviso || avisoRetenido) return
    const t = setTimeout(() => setAviso(0), DURACION_AVISO)
    return () => clearTimeout(t)
  }, [aviso, avisoRetenido])

  return (
    <ContextoFeedback.Provider value={abrirFeedback}>
      {children}

      {apertura && (
        <HojaFeedback
          captura={apertura.captura}
          capturaUrl={apertura.capturaUrl}
          contexto={apertura.contexto}
          ruta={apertura.ruta}
          quedan={apertura.quedan}
          onCerrar={cerrar}
        />
      )}

      {/* La región vive siempre en la página: así el lector de pantalla anuncia
          el aviso cuando aparece. Encima de la barra de abajo, sin taparla. */}
      <div
        role="status"
        data-captura="no"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-(--z-modal) flex justify-center"
      >
        {aviso > 0 && (
          <div
            onPointerEnter={() => setAvisoRetenido(true)}
            onPointerLeave={() => setAvisoRetenido(false)}
            onFocus={() => setAvisoRetenido(true)}
            onBlur={() => setAvisoRetenido(false)}
            className="pointer-events-auto flex w-full max-w-md items-center gap-2.5 rounded-[14px] bg-texto py-0.5 pr-2 pl-3.5 text-[15px] leading-snug text-fondo shadow-lg"
          >
            <IconoListo tamano={20} className="shrink-0" />
            <span className="min-w-0 flex-1">Enviado. Verás cuando se revise.</span>
            <Link
              href="/feedback"
              onClick={() => {
                // Se desmonta sin `pointerleave` ni `blur`: se suelta a mano.
                setAvisoRetenido(false)
                setAviso(0)
              }}
              className="tactil flex shrink-0 items-center rounded-lg px-2 font-bold underline underline-offset-3"
            >
              Ver
            </Link>
          </div>
        )}
      </div>
    </ContextoFeedback.Provider>
  )
}

/**
 * La fila «Enviar comentario · con captura» del panel de controles de la
 * lectura y la misa (maqueta, panel 0). El panel se cierra antes de la foto y
 * el foco vuelve a su botón «Controles».
 */
export function FilaEnviarComentario() {
  const manejadores = useDisparadorFeedback(() =>
    document.querySelector<HTMLElement>('[data-panel-toggle]'),
  )
  return (
    <button
      type="button"
      {...manejadores}
      className="tactil mx-auto flex min-h-[52px] w-full max-w-2xl items-center gap-3.5 border-t border-borde px-4 text-left text-base text-texto hover:bg-superficie"
    >
      <IconoComentario tamano={20} className="shrink-0 text-texto-tenue" />
      <span className="min-w-0 flex-1">Enviar comentario</span>
      <span className="shrink-0 text-sm text-texto-tenue">con captura</span>
    </button>
  )
}

/**
 * El ícono «Enviar comentario»: en las barras sin panel (el ensayo) y, siempre
 * a la vista, al lado del avatar de la cabecera — el mismo patrón de crm-mj y
 * del ERP (dueño, 2026-12-22). No aparece en las propias páginas de comentarios.
 */
export function BotonEnviarComentario() {
  const ruta = usePathname() ?? ''
  const manejadores = useDisparadorFeedback()
  if (ruta === '/feedback' || ruta.startsWith('/feedback/')) return null
  return (
    <button
      type="button"
      {...manejadores}
      aria-label="Enviar comentario"
      title="Enviar comentario"
      className={clasesBotonIcono('plano')}
    >
      <IconoComentario />
    </button>
  )
}
