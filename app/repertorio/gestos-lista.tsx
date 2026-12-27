'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ANCHO_GESTO, DECIDIR_PX, PRESION_LARGA_MS } from './gestos-constantes'
import { alternarEnsayo, archivarCanto, enviarAProximaMisa } from './acciones'
import { anclarFavorito } from '@/app/favoritas/acciones'
import { useSeleccion } from './seleccion'

/**
 * Los gestos de las filas del repertorio, por DELEGACIÓN (2026-11-20;
 * configurables y con presión larga desde el 2026-12-27).
 *
 * El servidor pinta cada fila dentro de `MarcoGestos`, con un botón detrás por
 * lado; este único componente escucha el contenedor: decide el eje, mueve el
 * frente de UNA fila y ejecuta la acción del botón tocado. Sin isla por fila.
 *
 * - Deslizar descubre el botón de ese lado; tocarlo ejecuta. Archivar pide un
 *   segundo toque.
 * - Mantener presionada una fila ~500 ms sin moverse alterna la favorita. Si
 *   el dedo se mueve (desplazar o deslizar) no cuenta, y el toque que llega al
 *   soltar no abre el canto. En el modo «Seleccionar» no hace nada.
 *
 * Cada acción vuelve a comprobar su capacidad en el servidor y la RLS decide.
 * Lo que cambia en la fila (corazón, en ensayo, archivada) se pinta al
 * instante en los `data-*` del marco y `router.refresh()` lo confirma.
 */
const TRANSICION = 'transform var(--transicion)'

type Gesto = {
  fila: HTMLElement
  frente: HTMLElement
  x: number
  y: number
  /** null = todavía sin decidir; true = horizontal (deslizar). */
  lado: boolean | null
  desdeX: number
}

type Aviso = { tipo: 'ok' | 'error'; texto: string }

export default function GestosDeLista({ children }: { children: ReactNode }) {
  const router = useRouter()
  const { habilitado: seleccionando } = useSeleccion()
  const contenedor = useRef<HTMLDivElement>(null)
  const gesto = useRef<Gesto | null>(null)
  const abierta = useRef<HTMLElement | null>(null)
  const tragarClic = useRef(false)
  const ocupado = useRef(new Set<string>())
  const presion = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ultimoPuntero = useRef<string>('mouse')
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current)
      if (presion.current) clearTimeout(presion.current)
    },
    []
  )

  const frenteDe = (fila: HTMLElement) => fila.querySelector<HTMLElement>(':scope > [data-frente]')
  const botonDe = (fila: HTMLElement, lado: 'derecha' | 'izquierda') =>
    fila.querySelector<HTMLButtonElement>(`:scope > [data-accion][data-lado="${lado}"]`)
  const filasDe = (cantoId: string) => [
    ...(contenedor.current?.querySelectorAll<HTMLElement>(`[data-fila-canto][data-canto="${cantoId}"]`) ?? []),
  ]

  function desplazoActual(frente: HTMLElement) {
    const matriz = getComputedStyle(frente).transform
    return matriz && matriz !== 'none' ? new DOMMatrixReadOnly(matriz).m41 : 0
  }

  function mover(frente: HTMLElement, desplazo: number) {
    frente.style.transform = desplazo === 0 ? '' : `translateX(${desplazo}px)`
  }

  /** Solo el botón descubierto es enfocable y visible para el lector. */
  function habilitarBotones(fila: HTMLElement, lado: 'derecha' | 'izquierda' | null) {
    for (const boton of fila.querySelectorAll<HTMLButtonElement>(':scope > [data-accion]')) {
      const visible = lado !== null && boton.dataset.lado === lado
      boton.tabIndex = visible ? 0 : -1
      boton.setAttribute('aria-hidden', visible ? 'false' : 'true')
      if (!visible) delete boton.dataset.confirmar
    }
  }

  function cerrar(fila: HTMLElement) {
    const frente = frenteDe(fila)
    if (frente) {
      frente.style.transition = TRANSICION
      mover(frente, 0)
    }
    habilitarBotones(fila, null)
    if (abierta.current === fila) abierta.current = null
  }

  function cerrarTodas(excepto?: HTMLElement) {
    for (const fila of contenedor.current?.querySelectorAll<HTMLElement>('[data-fila-canto]') ?? []) {
      if (fila !== excepto) cerrar(fila)
    }
  }

  function avisar(tipo: Aviso['tipo'], texto: string) {
    setAviso({ tipo, texto })
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => setAviso(null), 4000)
  }

  function cancelarPresion() {
    if (presion.current) clearTimeout(presion.current)
    presion.current = null
  }

  /** Favorita sí/no, desde el gesto o desde la presión larga. */
  async function alternarFavorita(cantoId: string) {
    const filas = filasDe(cantoId)
    if (filas.length === 0 || ocupado.current.has(cantoId)) return
    ocupado.current.add(cantoId)
    const anclar = filas[0].dataset.favorita !== 'si'
    const pintar = (si: boolean) => filas.forEach((f) => (f.dataset.favorita = si ? 'si' : 'no'))
    pintar(anclar)
    try {
      const r = await anclarFavorito(cantoId, anclar)
      if (!r.ok) {
        pintar(!anclar)
        avisar('error', r.error)
        return
      }
      avisar('ok', anclar ? 'Agregada a favoritas' : 'Quitada de favoritas')
      router.refresh()
    } catch {
      pintar(!anclar)
      avisar('error', 'No se guardó la favorita. Revisa tu conexión.')
    } finally {
      ocupado.current.delete(cantoId)
    }
  }

  /** El enlace del canto: Web Share si hay; si no, al portapapeles. */
  function compartir(fila: HTMLElement, cantoId: string) {
    const url = new URL(`/repertorio/${cantoId}`, window.location.origin).toString()
    const titulo = fila.dataset.titulo ?? 'Canto'
    const copiar = () => {
      if (!navigator.clipboard) return avisar('error', 'No se pudo copiar el enlace.')
      navigator.clipboard
        .writeText(url)
        .then(() => avisar('ok', 'Enlace copiado'))
        .catch(() => avisar('error', 'No se pudo copiar el enlace.'))
    }
    // Se llama dentro del toque: Web Share exige un gesto del usuario.
    if (typeof navigator.share === 'function') {
      navigator.share({ title: titulo, url }).catch((e: unknown) => {
        if ((e as { name?: string })?.name !== 'AbortError') copiar()
      })
    } else {
      copiar()
    }
  }

  async function correrAccion(boton: HTMLButtonElement) {
    const fila = boton.closest<HTMLElement>('[data-fila-canto]')
    const accion = boton.dataset.accion
    const cantoId = fila?.dataset.canto
    if (!fila || !accion || !cantoId) return

    if (accion === 'compartir') {
      compartir(fila, cantoId)
      cerrar(fila)
      return
    }
    if (accion === 'favorita') {
      cerrar(fila)
      await alternarFavorita(cantoId)
      return
    }
    if (accion === 'archivar' && boton.dataset.confirmar !== 'si') {
      boton.dataset.confirmar = 'si'
      avisar('ok', `Toca de nuevo para archivar «${fila.dataset.titulo ?? 'el canto'}»`)
      return
    }

    if (ocupado.current.has(cantoId)) return
    ocupado.current.add(cantoId)
    try {
      if (accion === 'ensayo') {
        const r = await alternarEnsayo(cantoId)
        if (!r.ok) return avisar('error', r.error)
        filasDe(cantoId).forEach((f) => (f.dataset.ensayo = r.enEnsayo ? 'si' : 'no'))
        avisar('ok', r.mensaje)
      } else if (accion === 'proxima_celebracion') {
        const r = await enviarAProximaMisa(cantoId)
        if (!r.ok) return avisar('error', r.error)
        avisar('ok', r.mensaje)
      } else if (accion === 'archivar') {
        const r = await archivarCanto(cantoId)
        if (!r.ok) return avisar('error', r.error)
        // La archivada sale de la lista (en cada momento donde estaba).
        filasDe(cantoId).forEach((f) => {
          const item = f.closest('li') ?? f
          item.hidden = true
        })
        avisar('ok', `Archivada «${fila.dataset.titulo ?? 'el canto'}»`)
      } else {
        return
      }
      cerrar(fila)
      router.refresh()
    } catch {
      avisar('error', 'No se pudo hacer. Revisa tu conexión.')
    } finally {
      ocupado.current.delete(cantoId)
    }
  }

  return (
    <div
      ref={contenedor}
      onPointerDown={(e) => {
        ultimoPuntero.current = e.pointerType
        tragarClic.current = false
        cancelarPresion()
        if (e.button !== 0) return
        const objetivo = e.target as HTMLElement
        // Los botones de gesto y la casilla de selección no inician nada.
        if (objetivo.closest('[data-accion], [role=checkbox]')) return
        const fila = objetivo.closest<HTMLElement>('[data-fila-canto]')
        const frente = fila && frenteDe(fila)
        if (!fila || !frente || !frente.contains(objetivo)) return
        gesto.current = { fila, frente, x: e.clientX, y: e.clientY, lado: null, desdeX: desplazoActual(frente) }
        // Presión larga = favorita, salvo con una fila abierta. Seleccionando
        // no hace nada: ni favorita ni abrir el canto al soltar.
        if (!abierta.current) {
          presion.current = setTimeout(() => {
            presion.current = null
            const g = gesto.current
            if (!g || g.lado !== null) return
            gesto.current = null
            tragarClic.current = true
            if (seleccionando) return
            navigator.vibrate?.(15)
            const cantoId = g.fila.dataset.canto
            if (cantoId) void alternarFavorita(cantoId)
          }, PRESION_LARGA_MS)
        }
      }}
      onPointerMove={(e) => {
        const g = gesto.current
        if (!g) return
        const dx = e.clientX - g.x
        const dy = e.clientY - g.y
        if (g.lado === null) {
          if (Math.abs(dx) < DECIDIR_PX && Math.abs(dy) < DECIDIR_PX) return
          // Se movió: ya no es una presión larga.
          cancelarPresion()
          g.lado = Math.abs(dx) > Math.abs(dy)
          if (!g.lado) {
            gesto.current = null
            return
          }
          g.frente.setPointerCapture(e.pointerId)
          g.frente.style.transition = 'none'
          cerrarTodas(g.fila)
        }
        tragarClic.current = true
        const derecha = botonDe(g.fila, 'derecha') ? ANCHO_GESTO : 0
        const izquierda = botonDe(g.fila, 'izquierda') ? ANCHO_GESTO : 0
        const crudo = g.desdeX + dx
        // Hasta el botón con resistencia; sin botón, apenas un rebote.
        if (crudo > derecha) mover(g.frente, derecha + Math.min((crudo - derecha) / 3, derecha ? 48 : 16))
        else if (crudo < -izquierda) mover(g.frente, -izquierda + Math.max((crudo + izquierda) / 3, izquierda ? -48 : -16))
        else mover(g.frente, crudo)
      }}
      onPointerUp={() => {
        cancelarPresion()
        const g = gesto.current
        gesto.current = null
        if (!g?.lado) return
        g.frente.style.transition = TRANSICION
        const actual = desplazoActual(g.frente)
        if (actual >= ANCHO_GESTO / 2 && botonDe(g.fila, 'derecha')) {
          mover(g.frente, ANCHO_GESTO)
          habilitarBotones(g.fila, 'derecha')
          abierta.current = g.fila
        } else if (actual <= -ANCHO_GESTO / 2 && botonDe(g.fila, 'izquierda')) {
          mover(g.frente, -ANCHO_GESTO)
          habilitarBotones(g.fila, 'izquierda')
          abierta.current = g.fila
        } else {
          cerrar(g.fila)
        }
      }}
      onPointerCancel={() => {
        cancelarPresion()
        const g = gesto.current
        gesto.current = null
        if (g) cerrar(g.fila)
      }}
      onContextMenu={(e) => {
        // En táctil, la presión larga es la favorita: ni menú del enlace ni
        // vista previa. Con el mouse, el menú de siempre.
        if (ultimoPuntero.current === 'mouse') return
        if (!(e.target as HTMLElement).closest('[data-fila-canto]')) return
        e.preventDefault()
      }}
      onClickCapture={(e) => {
        const objetivo = e.target as HTMLElement
        if (tragarClic.current) {
          tragarClic.current = false
          e.preventDefault()
          e.stopPropagation()
          return
        }
        const boton = objetivo.closest<HTMLButtonElement>('[data-accion]')
        if (boton) {
          e.preventDefault()
          e.stopPropagation()
          void correrAccion(boton)
          return
        }
        // Con una fila abierta, tocar cualquier frente la cierra sin navegar.
        if (abierta.current && objetivo.closest('[data-frente]')) {
          e.preventDefault()
          e.stopPropagation()
          cerrar(abierta.current)
        }
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {children}

      {/* Región viva siempre montada: el lector anuncia cada aviso nuevo. */}
      <div
        role="status"
        aria-live="polite"
        data-aviso-gestos
        className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--alto-barra-nav)+8px)] z-(--z-cabecera) mx-auto max-w-2xl"
      >
        {aviso && (
          <p
            className={`rounded-xl border bg-superficie px-3 py-2 text-sm shadow-lg ${
              aviso.tipo === 'error' ? 'border-peligro text-peligro' : 'border-borde-fuerte text-texto'
            }`}
          >
            {aviso.texto}
          </p>
        )}
      </div>
    </div>
  )
}
