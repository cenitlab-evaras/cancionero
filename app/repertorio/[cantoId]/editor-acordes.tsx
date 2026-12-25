'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ANCHO_CARACTER, columnasPara } from '@/lib/motores/cifrado-ancho'
import { renderizarCifrado, type LineaCifrado } from '@/lib/motores/renderizar-cifrado'
import {
  aChordPro,
  ajustarASilaba,
  buscarAcorde,
  moverAcorde,
  moverLinea,
  topeDe,
  type ModeloEdicion,
} from '@/lib/motores/editar-acordes'
import { textoCambios, useEdicion, type Seleccion } from './edicion'

/**
 * El cifrado del modo «Editar acordes»
 * (docs/superpowers/specs/2026-12-25-editar-acordes-design.md).
 *
 * Se pinta igual que la lectura (`renderizarCifrado` al ancho medido, misma
 * rejilla monoespaciada), pero VERSO POR VERSO: cada línea cruda se renderiza
 * sola, así cada renglón sabe a qué verso del cifrado pertenece y «◀ línea ▶»
 * corre el verso entero aunque a 360 px ocupe dos renglones.
 *
 * Los gestos:
 *   · arrastrar un acorde en horizontal (más de 8 px) lo mueve; puede pasar
 *     sobre otros y al soltar se ajusta al inicio de la sílaba más cercana;
 *   · tocar un acorde lo selecciona: ◀ ▶ (y las flechas del teclado) lo mueven
 *     una letra exacta, sin ajuste;
 *   · tocar la letra marca el verso: «◀ línea ▶» corre todos sus acordes.
 *
 * El desplazamiento vertical es del navegador (`touch-action: pan-y`) y la
 * selección de texto del teléfono se apaga solo acá (`user-select: none`).
 */

const ANCHO_INICIAL = 328

type Renglon = { linea: LineaCifrado; verso: number | null }

/** Los renglones de cada línea cruda, con el verso al que pertenecen. */
function renglones(modelo: ModeloEdicion, columnas: number): Renglon[][] {
  const cifrado = aChordPro(modelo).split('\n')
  const porLinea = new Map(modelo.versos.map((v) => [v.linea, v]))
  return cifrado.map((cruda, i) => {
    const verso = porLinea.get(i)
    const { lineas } = renderizarCifrado(cruda, { ancho: columnas })
    return lineas.map((linea) => ({
      verso: verso ? i : null,
      // El ordinal del renderizado suelto empieza en 0: se traduce al id del
      // modelo, que está en el mismo orden que los corchetes de la línea.
      linea: verso
        ? { ...linea, acordes: linea.acordes.map((a) => ({ ...a, indice: verso.acordes[a.indice].id })) }
        : linea,
    }))
  })
}

export default function EditorAcordes({
  cantoId,
  cifrado,
  tamano,
}: {
  cantoId: string
  /** El cifrado GUARDADO: el modo no transpone ni simplifica. */
  cifrado: string
  tamano: number
}) {
  const { sesion, iniciar, aplicar, seleccionar } = useEdicion()
  const contenedor = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(ANCHO_INICIAL)
  const iniciado = useRef(false)
  const arrastroReciente = useRef(0)
  const gesto = useRef<{
    btn: HTMLElement
    id: number
    col0: number
    tope: number
    x0: number
    y0: number
    charW: number
    activo: boolean
    destino: number
    pointerId: number
  } | null>(null)

  // Una sola vez por montaje: si se volvió con cambios, `iniciar` los conserva;
  // si la página se refresca con otro cifrado, la base sigue siendo la de antes
  // (el servidor detecta el choque al guardar).
  useEffect(() => {
    if (iniciado.current) return
    iniciado.current = true
    iniciar(cantoId, cifrado)
  }, [cantoId, cifrado, iniciar])

  useEffect(() => {
    const nodo = contenedor.current
    if (!nodo) return
    const observer = new ResizeObserver(([entrada]) => setAncho(entrada.contentRect.width))
    observer.observe(nodo)
    return () => observer.disconnect()
  }, [])

  const activa = sesion?.cantoId === cantoId ? sesion : null
  const modelo = activa?.modelo ?? null
  const seleccion = activa?.seleccion ?? null
  const columnas = columnasPara(tamano, ancho)

  function terminar() {
    const g = gesto.current
    gesto.current = null
    if (g) {
      g.btn.style.transform = ''
      g.btn.removeAttribute('data-arrastrando')
    }
    return g
  }

  const lineaSeleccionada = seleccion?.tipo === 'linea' ? seleccion.linea : null
  const acordeSeleccionado = seleccion?.tipo === 'acorde' ? seleccion.id : null
  const versoDelAcorde =
    modelo && acordeSeleccionado !== null ? (buscarAcorde(modelo, acordeSeleccionado)?.verso.linea ?? null) : null

  function pintarRenglon({ linea }: Renglon, clave: string) {
    if (linea.esSeparador) return <div key={clave} className="h-4" aria-hidden />
    if (linea.esComentario) {
      return (
        <div key={clave} className="mt-3 italic text-texto-tenue">
          {linea.texto}
        </div>
      )
    }
    let cursor = 0
    return (
      <div key={clave}>
        {linea.acordes.length > 0 && (
          <div className="whitespace-pre font-semibold text-acorde">
            {linea.acordes.map((a) => {
              const relleno = ' '.repeat(Math.max(0, a.columnaPintada - cursor))
              cursor = a.columnaPintada + a.acorde.length
              const elegido = a.indice === acordeSeleccionado
              return (
                <span key={a.indice}>
                  {relleno}
                  <button
                    type="button"
                    data-id={a.indice}
                    aria-pressed={elegido}
                    aria-label={`Acorde ${a.acorde}${elegido ? ', seleccionado' : ''}`}
                    className={cn(
                      'acorde-tocable cursor-grab rounded-[3px] active:cursor-grabbing data-arrastrando:bg-superficie-alta',
                      elegido && 'bg-superficie-alta outline-2 outline-offset-1 outline-texto'
                    )}
                  >
                    {a.acorde}
                  </button>
                </span>
              )
            })}
          </div>
        )}
        <div data-letra className="whitespace-pre text-texto">
          {linea.texto || ' '}
        </div>
      </div>
    )
  }

  return (
    <div ref={contenedor} style={{ containerType: 'inline-size' }}>
      <div
        className="cifrado touch-pan-y select-none [-webkit-touch-callout:none]"
        style={{ fontSize: `${tamano}px` }}
        aria-label="Cifrado en edición"
        onPointerDown={(e) => {
          if (!modelo || e.button !== 0) return
          const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')
          if (!btn) return
          const id = Number(btn.dataset.id)
          const hallado = buscarAcorde(modelo, id)
          if (!hallado) return
          const raiz = btn.closest<HTMLElement>('.cifrado')
          gesto.current = {
            btn,
            id,
            col0: hallado.acorde.columna,
            tope: topeDe(hallado.verso),
            x0: e.clientX,
            y0: e.clientY,
            charW: (Number.parseFloat(getComputedStyle(raiz ?? btn).fontSize) || 16) * ANCHO_CARACTER,
            activo: false,
            destino: hallado.acorde.columna,
            pointerId: e.pointerId,
          }
          btn.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const g = gesto.current
          if (!g || e.pointerId !== g.pointerId) return
          const dx = e.clientX - g.x0
          const dy = e.clientY - g.y0
          if (!g.activo) {
            // Vertical gana el navegador (desplazar); horizontal, el arrastre.
            if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) return
            g.activo = true
            g.btn.setAttribute('data-arrastrando', '')
          }
          g.destino = Math.max(0, Math.min(g.tope, g.col0 + Math.round(dx / g.charW)))
          g.btn.style.transform = `translateX(${(g.destino - g.col0) * g.charW}px)`
        }}
        onPointerUp={(e) => {
          const actual = gesto.current
          if (!actual || e.pointerId !== actual.pointerId) return
          const g = terminar()
          if (!g || !g.activo || !modelo) return
          arrastroReciente.current = Date.now()
          const hallado = buscarAcorde(modelo, g.id)
          if (!hallado) return
          const destino = hallado.verso.soloAcordes ? g.destino : ajustarASilaba(hallado.verso.texto, g.destino)
          aplicar(moverAcorde(modelo, g.id, destino), { tipo: 'acorde', id: g.id })
        }}
        onPointerCancel={() => {
          terminar()
        }}
        onClick={(e) => {
          if (Date.now() - arrastroReciente.current < 250) return
          const objetivo = e.target as HTMLElement
          const btn = objetivo.closest<HTMLElement>('[data-id]')
          if (btn) {
            const id = Number(btn.dataset.id)
            seleccionar(acordeSeleccionado === id ? null : { tipo: 'acorde', id })
            return
          }
          const verso = objetivo.closest<HTMLElement>('[data-verso]')
          if (verso) {
            const linea = Number(verso.dataset.verso)
            seleccionar(lineaSeleccionada === linea ? null : { tipo: 'linea', linea })
            return
          }
          seleccionar(null)
        }}
      >
        {modelo &&
          renglones(modelo, columnas).map((grupo, i) => {
            if (grupo.length === 0) return null
            const verso = grupo[0].verso
            if (verso === null) return grupo.map((r, j) => pintarRenglon(r, `${i}-${j}`))
            const marcada = lineaSeleccionada === verso || versoDelAcorde === verso
            return (
              <div
                key={i}
                data-verso={verso}
                className={cn(
                  // La marca va en el margen (los 16 px de `px-4`): no le quita columnas a la letra.
                  'relative cursor-pointer',
                  marcada &&
                    "before:absolute before:top-0.5 before:bottom-0.5 before:-left-2.5 before:w-[3px] before:rounded-full before:bg-texto before:content-['']",
                  lineaSeleccionada === verso && 'bg-superficie'
                )}
              >
                {grupo.map((r, j) => pintarRenglon(r, `${i}-${j}`))}
              </div>
            )
          })}
      </div>
    </div>
  )
}

/**
 * La barra del modo: reemplaza a la barra de lectura mientras dura. Arriba, lo
 * de la selección (◀ ▶ del acorde o «◀ línea ▶»); abajo, Deshacer · Cancelar ·
 * Guardar (n). Todo de 44 px.
 */
export function BarraEdicion({ cantoId, lecturaHref }: { cantoId: string; lecturaHref: string }) {
  const { sesion, cambios, guardando, error, aplicar, deshacer, descartar, guardar } = useEdicion()
  const router = useRouter()
  const activa = sesion?.cantoId === cantoId ? sesion : null
  const modelo = activa?.modelo ?? null
  const seleccion: Seleccion = activa?.seleccion ?? null
  const elegido = modelo && seleccion?.tipo === 'acorde' ? buscarAcorde(modelo, seleccion.id) : null
  const verso = modelo && seleccion?.tipo === 'linea' ? modelo.versos.find((v) => v.linea === seleccion.linea) : null

  function correrAcorde(delta: number) {
    if (!modelo || !elegido) return
    aplicar(moverAcorde(modelo, elegido.acorde.id, elegido.acorde.columna + delta))
  }
  function correrLinea(delta: number) {
    if (!modelo || !verso) return
    aplicar(moverLinea(modelo, verso.linea, delta))
  }

  // Flechas del teclado en escritorio: una letra el acorde, o la línea marcada.
  useEffect(() => {
    if (!modelo || (!elegido && !verso)) return
    const alTeclado = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      const delta = e.key === 'ArrowLeft' ? -1 : 1
      if (elegido) aplicar(moverAcorde(modelo, elegido.acorde.id, elegido.acorde.columna + delta))
      else if (verso) aplicar(moverLinea(modelo, verso.linea, delta))
    }
    document.addEventListener('keydown', alTeclado)
    return () => document.removeEventListener('keydown', alTeclado)
  }, [modelo, elegido, verso, aplicar])

  function salir() {
    router.replace(lecturaHref, { scroll: false })
    descartar()
  }

  const conflicto = !!error && error.startsWith('Alguien cambió')

  return (
    <div data-barra-edicion className="border-t border-borde bg-fondo pb-[env(safe-area-inset-bottom)]">
      {error && (
        <div role="alert" className="mx-auto flex max-w-2xl items-center gap-2 px-4 pt-2 text-sm text-peligro">
          <span className="min-w-0 flex-1">{error}</span>
          {conflicto && (
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                salir()
                router.refresh()
              }}
            >
              Recargar
            </Button>
          )}
        </div>
      )}

      <div className="mx-auto flex min-h-14 w-full max-w-2xl items-center gap-2 px-3 pt-1.5" aria-live="polite">
        {elegido ? (
          <>
            <Button variant="outline" size="icon-lg" aria-label="Correr el acorde una letra a la izquierda" disabled={elegido.acorde.columna <= 0} onClick={() => correrAcorde(-1)}>
              ◀
            </Button>
            <span className="min-w-0 flex-1 truncate text-center text-sm text-texto-tenue">
              <span className="font-cifrado text-base font-bold text-acorde">{elegido.acorde.acorde}</span> · una letra
            </span>
            <Button variant="outline" size="icon-lg" aria-label="Correr el acorde una letra a la derecha" disabled={elegido.acorde.columna >= topeDe(elegido.verso)} onClick={() => correrAcorde(1)}>
              ▶
            </Button>
          </>
        ) : verso ? (
          <>
            <Button variant="outline" size="icon-lg" aria-label="Correr la línea una letra a la izquierda" onClick={() => correrLinea(-1)}>
              ◀
            </Button>
            <span className="min-w-0 flex-1 text-center text-sm text-texto">línea</span>
            <Button variant="outline" size="icon-lg" aria-label="Correr la línea una letra a la derecha" onClick={() => correrLinea(1)}>
              ▶
            </Button>
          </>
        ) : (
          <p className="flex-1 text-center text-sm text-texto-tenue">
            Arrastra un acorde, o toca una línea para correrla entera.
          </p>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-2xl items-center gap-2 px-3 py-1.5">
        <Button variant="outline" size="lg" disabled={!activa || activa.pila.length === 0 || guardando} onClick={deshacer}>
          Deshacer
        </Button>
        <Button variant="ghost" size="lg" disabled={guardando} onClick={salir}>
          Cancelar
        </Button>
        <Button
          size="lg"
          className="ml-auto font-bold"
          disabled={cambios === 0 || guardando}
          onClick={async () => {
            if (await guardar()) {
              salir()
              router.refresh()
            }
          }}
        >
          {guardando ? 'Guardando…' : cambios > 0 ? `Guardar (${cambios})` : 'Guardar'}
        </Button>
      </div>
      <span className="sr-only" aria-live="polite">
        {cambios > 0 ? `${textoCambios(cambios)} sin guardar` : ''}
      </span>
    </div>
  )
}
