'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useTransition,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import type { Contexto } from '@/lib/motores/feedback'
import { marcarFeedback } from '../acciones'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'
import {
  IconoAlerta,
  IconoBajar,
  IconoExterno,
  IconoImagen,
  IconoListo,
  IconoLupa,
  IconoSubir,
  IconoVolver,
} from '@/app/componentes/iconos'

/** `captura` = «con captura»; `null` = todos. */
export type Filtro = 'falla' | 'idea' | 'captura' | null

/** Un comentario ya listo para pintar: las fechas vienen formateadas del servidor. */
export type Comentario = {
  id: string
  autor: string
  /** «Usuario · Coro San José»: rol y coro, nunca correo ni teléfono. */
  quien: string
  tipo: 'falla' | 'idea' | null
  texto: string
  ruta: string | null
  contexto: Contexto
  imagenUrl: string | null
  estado: 'nuevo' | 'revisado'
  creadoEn: string
  revisadoEn: string | null
  /** «Hoy 12:10», «18 dic». */
  cuando: string
  /** «martes 22 dic 2026 · 12:10:43». */
  enviado: string
  revisado: string | null
}

type Aviso = { texto: string; error?: boolean; deshacer?: Comentario; vez: number }

const TIPO = { falla: 'Algo falla', idea: 'Una idea' } as const
/** El id de un canto en el contexto (el servidor ya lo exige); aquí se vuelve a mirar. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const DURACION_AVISO = 6000
/** El `lg` de Tailwind: desde aquí lista y detalle van lado a lado. */
const ESCRITORIO = '(min-width: 1024px)'

const esEscritorio = () => window.matchMedia(ESCRITORIO).matches

/** El mismo orden que la consulta: nuevos del más viejo al más nuevo; revisados, el último revisado arriba. */
function ordenar(lista: Comentario[], estado: 'nuevo' | 'revisado'): Comentario[] {
  return [...lista].sort((a, b) =>
    estado === 'nuevo'
      ? a.creadoEn.localeCompare(b.creadoEn)
      : (b.revisadoEn ?? '').localeCompare(a.revisadoEn ?? '')
  )
}

/** Un solo «/» al inicio, sin «\» ni controles: el servidor ya lo exige; aquí se vuelve a mirar. */
function rutaInterna(ruta: string | null): string | null {
  if (!ruta || !ruta.startsWith('/') || ruta.startsWith('//') || ruta.includes('\\')) return null
  return /[\u0000-\u001f\u007f]/.test(ruta) ? null : ruta
}

/** ¿El evento viene de un lugar donde se escribe? Ahí los atajos no existen. */
function escribiendo(objetivo: EventTarget | null): boolean {
  if (!(objetivo instanceof HTMLElement)) return false
  return objetivo.isContentEditable || !!objetivo.closest('input, textarea, select, [contenteditable]')
}

/**
 * La isla de la bandeja de comentarios (2026-12-22): selección, atajos y
 * Deshacer. La selección vive en `?id` con el History API nativo (Next lo
 * integra con `useSearchParams`): cambiar de comentario no vuelve a pedir la
 * página ni a firmar las capturas. Marcar sí pasa por el servidor; mientras
 * tanto el comentario se esconde aquí para que la bandeja responda al tiro, y
 * al volver la respuesta se refresca la página (conteos de las pestañas).
 */
export default function Bandeja({
  comentarios,
  estado,
  vacio,
  encabezado,
}: {
  comentarios: Comentario[]
  estado: 'nuevo' | 'revisado'
  vacio: string
  encabezado: ReactNode
}) {
  const parametros = useSearchParams()
  const router = useRouter()
  const idUrl = parametros.get('id')

  // Marcados aquí, a la espera de que la página vuelva sin ellos.
  const [ocultos, setOcultos] = useState<ReadonlySet<string>>(() => new Set())
  // Devueltos con Deshacer, a la espera de que la página vuelva con ellos.
  const [devueltos, setDevueltos] = useState<ReadonlyMap<string, Comentario>>(() => new Map())
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [avisoRetenido, setAvisoRetenido] = useState(false)
  const [, empezar] = useTransition()

  const tituloDetalle = useRef<HTMLHeadingElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  // Cuántas entradas del historial agregó esta bandeja (para que «volver» sea `back`).
  const empujadas = useRef(0)

  const visibles = useMemo(() => {
    const porId = new Map(comentarios.map((c) => [c.id, c]))
    for (const [id, c] of devueltos) if (!porId.has(id)) porId.set(id, c)
    return ordenar(
      [...porId.values()].filter((c) => !ocultos.has(c.id)),
      estado
    )
  }, [comentarios, devueltos, ocultos, estado])

  const elegido = visibles.find((c) => c.id === idUrl) ?? null
  // En escritorio siempre hay uno a la vista; en el teléfono, solo el que se abrió.
  const seleccionado = elegido ?? visibles[0] ?? null
  const abiertoEnTelefono = elegido !== null

  const urlCon = (id: string | null) => {
    const q = new URLSearchParams(window.location.search)
    if (id) q.set('id', id)
    else q.delete('id')
    const s = q.toString()
    return `${window.location.pathname}${s ? `?${s}` : ''}`
  }

  const ir = (id: string | null, modo: 'push' | 'replace') => {
    if (modo === 'push') {
      empujadas.current += 1
      window.history.pushState(null, '', urlCon(id))
    } else {
      window.history.replaceState(null, '', urlCon(id))
    }
  }

  const mostrarAviso = (a: Omit<Aviso, 'vez'>) => {
    setAvisoRetenido(false)
    setAviso((previo) => ({ ...a, vez: (previo?.vez ?? 0) + 1 }))
  }

  // El aviso dura 6 s, salvo mientras se lo toca o tiene el foco.
  useEffect(() => {
    if (!aviso || avisoRetenido) return
    const t = setTimeout(() => setAviso(null), DURACION_AVISO)
    return () => clearTimeout(t)
  }, [aviso, avisoRetenido])

  const abrir = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    // Con modificadores (abrir en otra pestaña) manda el navegador.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    if (id === idUrl) return
    ir(id, 'push')
    if (!esEscritorio()) {
      requestAnimationFrame(() => {
        window.scrollTo(0, 0)
        tituloDetalle.current?.focus({ preventScroll: true })
      })
    }
  }

  const volverALaLista = () => {
    const id = idUrl
    if (empujadas.current > 0) {
      empujadas.current -= 1
      window.history.back()
    } else {
      ir(null, 'replace')
    }
    // El foco vuelve a la fila que se había abierto.
    requestAnimationFrame(() => document.getElementById(`fb-${id}`)?.focus())
  }

  /** Después de sacar `c` de la lista: en escritorio pasa al siguiente; en el teléfono, a la lista. */
  const seguirDespuesDe = (c: Comentario) => {
    const i = visibles.findIndex((x) => x.id === c.id)
    const siguiente = visibles[i + 1] ?? visibles[i - 1] ?? null
    ir(esEscritorio() ? (siguiente?.id ?? null) : null, 'replace')
  }

  const ocultar = (id: string, si: boolean) =>
    setOcultos((previo) => {
      const s = new Set(previo)
      if (si) s.add(id)
      else s.delete(id)
      return s
    })

  const marcar = (c: Comentario) => {
    if (c.estado !== 'nuevo' || ocultos.has(c.id)) return
    ocultar(c.id, true)
    setDevueltos((previo) => {
      const m = new Map(previo)
      m.delete(c.id)
      return m
    })
    seguirDespuesDe(c)
    mostrarAviso({ texto: `${c.autor}: marcado revisado`, deshacer: c })
    empezar(async () => {
      const r = await marcarFeedback(c.id, true)
      if (r.ok) return router.refresh()
      ocultar(c.id, false)
      mostrarAviso({ texto: r.mensaje ?? 'No pudimos marcarlo. Inténtalo de nuevo.', error: true })
    })
  }

  const deshacer = (c: Comentario) => {
    setAviso(null)
    ocultar(c.id, false)
    setDevueltos((previo) => new Map(previo).set(c.id, c))
    ir(c.id, 'replace')
    empezar(async () => {
      const r = await marcarFeedback(c.id, false)
      if (r.ok) return router.refresh()
      ocultar(c.id, true)
      mostrarAviso({ texto: r.mensaje ?? 'No pudimos deshacerlo. Inténtalo de nuevo.', error: true })
    })
  }

  /** Desde Revisados: el comentario vuelve a esperar revisión. */
  const volverANuevos = (c: Comentario) => {
    if (c.estado !== 'revisado' || ocultos.has(c.id)) return
    ocultar(c.id, true)
    seguirDespuesDe(c)
    mostrarAviso({ texto: `${c.autor}: volvió a nuevos` })
    empezar(async () => {
      const r = await marcarFeedback(c.id, false)
      if (r.ok) return router.refresh()
      ocultar(c.id, false)
      mostrarAviso({ texto: r.mensaje ?? 'No pudimos cambiarlo. Inténtalo de nuevo.', error: true })
    })
  }

  const ampliar = (c: Comentario) => {
    if (c.imagenUrl) window.open(c.imagenUrl, '_blank', 'noopener,noreferrer')
  }

  // Atajos: ↑ ↓ pasan, R marca revisado, Z amplía la captura. Nunca mientras se
  // escribe, con modificadores, con un diálogo abierto o sin el detalle a la vista.
  const alTeclear = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
    if (escribiendo(e.target)) return
    if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return
    if (!seleccionado || !(esEscritorio() || abiertoEnTelefono)) return

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const i = visibles.findIndex((c) => c.id === seleccionado.id)
      const otro = visibles[e.key === 'ArrowDown' ? i + 1 : i - 1]
      if (!otro) return
      ir(otro.id, 'replace')
      const fila = document.getElementById(`fb-${otro.id}`)
      fila?.scrollIntoView({ block: 'nearest' })
      // Si el foco estaba en la lista, acompaña a la selección.
      if (lista.current?.contains(document.activeElement)) fila?.focus({ preventScroll: true })
      return
    }
    if (e.repeat) return
    const tecla = e.key.toLowerCase()
    if (tecla === 'r' && estado === 'nuevo') {
      e.preventDefault()
      marcar(seleccionado)
    } else if (tecla === 'z' && seleccionado.imagenUrl) {
      e.preventDefault()
      ampliar(seleccionado)
    }
  })

  useEffect(() => {
    const oyente = (e: KeyboardEvent) => alTeclear(e)
    window.addEventListener('keydown', oyente)
    return () => window.removeEventListener('keydown', oyente)
  }, [])

  // El «atrás» del navegador gasta una de las entradas que agregó la bandeja:
  // así «Comentarios» nunca hace `back` fuera de esta página.
  useEffect(() => {
    const alVolver = () => {
      empujadas.current = Math.max(0, empujadas.current - 1)
    }
    window.addEventListener('popstate', alVolver)
    return () => window.removeEventListener('popstate', alVolver)
  }, [])

  return (
    <>
      <div className="lg:grid lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start">
        <section
          aria-label="Lista de comentarios"
          className={`${abiertoEnTelefono ? 'hidden lg:block' : ''} lg:border-r lg:border-borde lg:pr-5`}
        >
          {encabezado}

          {visibles.length === 0 ? (
            <p className="mt-6 max-w-prose text-texto-tenue">{vacio}</p>
          ) : (
            <ul ref={lista} className="mt-3 lg:-mx-3">
              {visibles.map((c) => (
                <li key={c.id}>
                  <a
                    id={`fb-${c.id}`}
                    href={hrefDeFila(parametros, c.id)}
                    onClick={(e) => abrir(e, c.id)}
                    aria-current={elegido?.id === c.id ? 'true' : undefined}
                    className={`tactil block border-b border-borde px-0 py-3 lg:rounded-[10px] lg:border-b-0 lg:px-3 ${
                      seleccionado?.id === c.id ? 'lg:bg-superficie-alta' : 'lg:hover:bg-superficie'
                    }`}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <b className="min-w-0 truncate text-[15px]">{c.autor}</b>
                      <span className="shrink-0 text-[13px] text-texto-tenue">{c.cuando}</span>
                    </span>
                    <span className="mt-1 line-clamp-2 text-[15px] leading-snug break-words lg:text-sm">
                      {c.texto}
                    </span>
                    <span className="mt-1.5 flex items-center gap-2 text-xs text-texto-tenue">
                      {c.tipo && (
                        <Pastilla>
                          {c.tipo === 'falla' && c.contexto.canto ? 'Error en un canto' : TIPO[c.tipo]}
                        </Pastilla>
                      )}
                      {c.imagenUrl ? (
                        <span className="inline-flex items-center gap-1">
                          <IconoImagen tamano={16} />
                          Con captura
                        </span>
                      ) : (
                        'Sin captura'
                      )}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        {seleccionado && (
          <div className={`${abiertoEnTelefono ? '' : 'hidden lg:block'} lg:sticky lg:top-4 lg:pl-8`}>
            <Detalle
              key={seleccionado.id}
              c={seleccionado}
              tituloRef={tituloDetalle}
              alVolver={volverALaLista}
              alMarcar={() => marcar(seleccionado)}
              alVolverANuevos={() => volverANuevos(seleccionado)}
              alAmpliar={() => ampliar(seleccionado)}
            />
          </div>
        )}
      </div>

      {/* La región vive siempre en la página: así el lector de pantalla anuncia el aviso. */}
      <div
        role="status"
        data-captura="no"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--alto-barra-nav)+0.75rem)] z-(--z-modal) flex justify-center"
      >
        {aviso && (
          <div
            key={aviso.vez}
            onPointerEnter={() => setAvisoRetenido(true)}
            onPointerLeave={() => setAvisoRetenido(false)}
            onFocus={() => setAvisoRetenido(true)}
            onBlur={() => setAvisoRetenido(false)}
            className="pointer-events-auto flex w-full max-w-md items-center gap-2.5 rounded-[14px] bg-texto py-0.5 pr-2 pl-3.5 text-[15px] leading-snug text-fondo shadow-lg"
          >
            {aviso.error ? (
              <IconoAlerta tamano={20} className="shrink-0" />
            ) : (
              <IconoListo tamano={20} className="shrink-0" />
            )}
            <span className="min-w-0 flex-1 py-2.5">{aviso.texto}</span>
            {aviso.deshacer && (
              <button
                type="button"
                onClick={() => aviso.deshacer && deshacer(aviso.deshacer)}
                className="tactil flex shrink-0 items-center rounded-lg px-2 font-bold underline underline-offset-3"
              >
                Deshacer
              </button>
            )}
          </div>
        )}
      </div>
    </>
  )
}

/** El `href` de una fila, para el primer render y para abrir en otra pestaña. */
function hrefDeFila(parametros: { toString(): string }, id: string) {
  const q = new URLSearchParams(parametros.toString())
  q.set('id', id)
  return `/feedback/recibidos?${q.toString()}`
}

function Pastilla({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded-full border border-borde-fuerte px-2 py-px text-xs font-bold text-texto-tenue">
      {children}
    </span>
  )
}

function Tecla({ children, etiqueta }: { children: ReactNode; etiqueta?: string }) {
  return (
    <kbd
      aria-label={etiqueta}
      className="inline-flex min-w-5 items-center justify-center rounded-[5px] border border-b-2 border-current px-1 font-[inherit] text-xs leading-4"
    >
      {children}
    </kbd>
  )
}

function Detalle({
  c,
  tituloRef,
  alVolver,
  alMarcar,
  alVolverANuevos,
  alAmpliar,
}: {
  c: Comentario
  tituloRef: RefObject<HTMLHeadingElement | null>
  alVolver: () => void
  alMarcar: () => void
  alVolverANuevos: () => void
  alAmpliar: () => void
}) {
  const ruta = rutaInterna(c.ruta)
  const x = c.contexto
  const lectura = [
    x.tono ? `Tono ${x.tono}` : null,
    x.letra !== undefined ? `letra ${x.letra}` : null,
    x.acordes !== undefined ? `acordes ${x.acordes ? 'sí' : 'no'}` : null,
    x.tema ? `tema ${x.tema}` : null,
  ].filter(Boolean)
  const equipo = [
    x.navegador ?? null,
    x.ancho !== undefined && x.alto !== undefined ? `${x.ancho}×${x.alto}` : null,
  ].filter(Boolean)

  const filas: [string, ReactNode][] = []
  if (ruta) {
    filas.push([
      'Pantalla',
      <Link
        key="ruta"
        href={ruta}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-6 items-center gap-1 break-all text-texto underline underline-offset-3"
      >
        {x.titulo ? `${x.titulo} · ${ruta}` : ruta}
        <IconoExterno tamano={16} className="shrink-0" />
        <span className="sr-only"> (se abre en otra pestaña)</span>
      </Link>,
    ])
  } else if (x.titulo) {
    filas.push(['Pantalla', x.titulo])
  }
  // «Reportar un error» de la lectura (2026-12-25): el enlace directo al canto.
  if (x.canto && UUID.test(x.canto)) {
    filas.push([
      'Canto',
      <Link
        key="canto"
        href={`/repertorio/${x.canto}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-6 items-center gap-1 break-words text-texto underline underline-offset-3"
      >
        {x.titulo ?? 'Abrir el canto'}
        <IconoExterno tamano={16} className="shrink-0" />
        <span className="sr-only"> (se abre en otra pestaña)</span>
      </Link>,
    ])
  }
  if (x.misa) filas.push(['Celebración', x.misa])
  if (lectura.length) filas.push(['Lectura', lectura.join(' · ')])
  if (equipo.length) filas.push(['Equipo', equipo.join(' · ')])
  if (x.version) filas.push(['Versión', x.version])
  filas.push(['Enviado', c.enviado])
  if (c.revisado) filas.push(['Revisado', c.revisado])

  return (
    <article aria-labelledby={`fb-titulo-${c.id}`} className="pt-2 lg:pt-6">
      <div className="-ml-3 lg:hidden">
        <button
          type="button"
          onClick={alVolver}
          className={clasesBotonIcono('plano', 'px-3')}
        >
          <IconoVolver />
          <span className="text-sm">Comentarios</span>
        </button>
      </div>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-8">
        <div className="min-w-0">
          <div className="mt-2 flex items-baseline justify-between gap-3 lg:mt-0">
            <h2
              ref={tituloRef}
              id={`fb-titulo-${c.id}`}
              tabIndex={-1}
              className="min-w-0 font-titulo text-[1.375rem] leading-tight font-extrabold tracking-tight break-words outline-none"
            >
              {c.autor}
            </h2>
            {c.tipo && (
              <Pastilla>{c.tipo === 'falla' && c.contexto.canto ? 'Error en un canto' : TIPO[c.tipo]}</Pastilla>
            )}
          </div>
          <p className="mt-1 text-sm text-texto-tenue">{c.quien}</p>

          <p className="mt-4 max-w-[60ch] text-lg leading-relaxed break-words whitespace-pre-line">
            {c.texto}
          </p>

          {c.estado === 'nuevo' ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
              <button
                type="button"
                onClick={alMarcar}
                aria-keyshortcuts="R"
                className="tactil inline-flex min-h-12 items-center gap-2 rounded-full bg-acento px-5 font-bold text-sobre-acento hover:brightness-110 active:brightness-95"
              >
                <IconoListo tamano={20} />
                Marcar revisado
                <span className="hidden lg:inline-flex">
                  <Tecla>R</Tecla>
                </span>
              </button>
              <p className="text-sm text-texto-tenue">
                Pasa al siguiente. La captura se borra 30 días después.
              </p>
            </div>
          ) : (
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
              <button
                type="button"
                onClick={alVolverANuevos}
                className="tactil inline-flex min-h-12 items-center rounded-full border border-borde-fuerte px-5 font-bold text-texto hover:bg-superficie"
              >
                Volver a nuevos
              </button>
            </div>
          )}

          <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
            {filas.map(([dt, dd]) => (
              <div key={dt} className="contents">
                <dt className="text-texto-tenue">{dt}</dt>
                <dd className="min-w-0 break-words tabular-nums">{dd}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-6 hidden items-center gap-1.5 text-sm text-texto-tenue lg:flex">
            <Tecla etiqueta="Flecha arriba">
              <IconoSubir tamano={14} />
            </Tecla>
            <Tecla etiqueta="Flecha abajo">
              <IconoBajar tamano={14} />
            </Tecla>
            <span>pasar ·</span>
            {c.estado === 'nuevo' && (
              <>
                <Tecla>R</Tecla>
                <span>revisado ·</span>
              </>
            )}
            {c.imagenUrl ? (
              <>
                <Tecla>Z</Tecla>
                <span>ampliar captura</span>
              </>
            ) : (
              <span>sin captura</span>
            )}
          </p>
        </div>

        <div className="mt-6 xl:mt-0">
          {c.imagenUrl ? (
            <a
              href={c.imagenUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                e.preventDefault()
                alAmpliar()
              }}
              aria-label="Ampliar captura (se abre en otra pestaña)"
              aria-keyshortcuts="Z"
              className="relative block aspect-[360/740] w-full max-w-[340px] cursor-zoom-in overflow-hidden rounded-2xl border border-borde-fuerte bg-fondo lg:h-[min(690px,75dvh)] lg:w-auto lg:max-w-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={c.imagenUrl}
                alt={`Captura de la pantalla que mandó ${c.autor}`}
                className="size-full object-contain"
              />
              <span className="absolute right-2.5 bottom-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-borde-fuerte bg-superficie px-3 text-[13px] text-texto">
                <IconoLupa tamano={16} />
                Ampliar
              </span>
            </a>
          ) : (
            <p className="flex items-center gap-2 text-sm text-texto-tenue">
              <IconoImagen tamano={18} />
              Sin captura
            </p>
          )}
        </div>
      </div>
    </article>
  )
}
