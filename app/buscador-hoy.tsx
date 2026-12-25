'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { IconoBuscar } from '@/app/componentes/iconos'
import { resaltarCoincidencia } from '@/lib/motores/resaltar'

type Resultado = { id: string; titulo: string; momento: string | null; tonalidad: string | null }

/** Lo bastante corto para sentirse «al instante» sin una consulta por tecla. */
const ESPERA_MS = 150

const hrefCanto = (id: string) => `/repertorio/${id}?desde=hoy`
const hrefTodos = (q: string) => `/buscar?q=${encodeURIComponent(q)}`

/**
 * El buscador de cantos de Hoy (el dueño, 2026-12-25: la gente escribía el
 * título en «¿Qué quieres ver?» del widget creyendo que buscaba).
 *
 * Mientras se escribe pide a `/api/buscar` hasta 5 cantos (la RLS decide; el
 * repertorio no viaja al cliente) y los muestra debajo con lo buscado en
 * ámbar. Combobox ARIA: ↑↓ recorren, Enter abre el marcado —o va a `/buscar`
 * si no hay ninguno—, Escape cierra. Sin JavaScript es un formulario GET a
 * `/buscar`, la búsqueda de siempre.
 */
export default function BuscadorHoy({ className = 'mt-4' }: { className?: string }) {
  const router = useRouter()
  const idLista = useId()
  const [termino, setTermino] = useState('')
  // La respuesta guarda para qué término fue: así nunca se muestra una lista
  // vieja bajo un texto nuevo, ni «sin resultados» antes de preguntar.
  const [respuesta, setRespuesta] = useState<{ q: string; cantos: Resultado[] } | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(-1)
  const contenedor = useRef<HTMLDivElement>(null)

  const q = termino.trim()

  useEffect(() => {
    if (!q) return
    const control = new AbortController()
    const espera = setTimeout(async () => {
      try {
        const r = await fetch(`/api/buscar?q=${encodeURIComponent(q)}`, { signal: control.signal })
        if (!r.ok) return
        const datos = (await r.json()) as { cantos: Resultado[] }
        setRespuesta({ q, cantos: datos.cantos })
        setActivo(-1)
      } catch {
        // Abortada por una tecla nueva, o sin red: el formulario sigue sirviendo.
      }
    }, ESPERA_MS)
    return () => {
      clearTimeout(espera)
      control.abort()
    }
  }, [q])

  const vigente = respuesta && respuesta.q === q ? respuesta.cantos : null
  const visible = abierto && q !== '' && vigente !== null
  // Las opciones navegables: los cantos y, al final, «Ver todos».
  const total = vigente && vigente.length > 0 ? vigente.length + 1 : 0
  const idOpcion = (i: number) => `${idLista}-${i}`

  function alTeclear(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      if (visible) {
        e.preventDefault()
        setAbierto(false)
        setActivo(-1)
      }
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!total) return
      e.preventDefault()
      setAbierto(true)
      const paso = e.key === 'ArrowDown' ? 1 : -1
      // El ciclo pasa por «ninguno» (-1): de vuelta al campo, como al empezar.
      setActivo((a) => ((a + 1 + paso + total + 1) % (total + 1)) - 1)
      return
    }
    if (e.key === 'Enter' && visible && vigente && activo >= 0 && activo < vigente.length) {
      e.preventDefault()
      router.push(hrefCanto(vigente[activo].id))
    }
    // Enter sin un canto marcado: el formulario va a /buscar?q=…
  }

  return (
    <div
      ref={contenedor}
      className={`relative ${className}`}
      onBlur={(e) => {
        if (!contenedor.current?.contains(e.relatedTarget as Node | null)) setAbierto(false)
      }}
    >
      <form action="/buscar" role="search" onSubmit={(e) => !q && e.preventDefault()}>
        <label className="flex h-12 items-center gap-2.5 rounded-2xl border border-borde-fuerte bg-superficie px-3.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-acento">
          <IconoBuscar tamano={18} className="shrink-0 text-texto-tenue" />
          {/* `text-base`: con menos de 16 px, Safari de iPhone agranda la página al enfocar. */}
          <input
            type="search"
            name="q"
            value={termino}
            onChange={(e) => {
              setTermino(e.target.value)
              setAbierto(true)
              setActivo(-1)
            }}
            onFocus={() => setAbierto(true)}
            onKeyDown={alTeclear}
            placeholder="Buscar un canto…"
            aria-label="Buscar un canto por título, autor o número"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={visible}
            aria-controls={idLista}
            aria-activedescendant={visible && activo >= 0 ? idOpcion(activo) : undefined}
            enterKeyHint="search"
            autoComplete="off"
            // El anillo de foco lo lleva el campo entero (la etiqueta), no el
            // texto de adentro: dos anillos anidados se leen como un error.
            style={{ outline: 'none' }}
            className="min-w-0 flex-1 bg-transparent text-base text-texto outline-none placeholder:text-texto-tenue"
          />
        </label>
        <button type="submit" className="sr-only">
          Buscar
        </button>
      </form>

      <div
        id={idLista}
        role="listbox"
        aria-label="Cantos que coinciden"
        hidden={!visible}
        className="mt-1.5 overflow-hidden rounded-2xl border border-borde bg-superficie"
      >
        {visible && vigente.length === 0 && (
          <p className="flex min-h-12 items-center px-3.5 text-[15px] text-texto-tenue">
            No encontramos cantos con «{q}»
          </p>
        )}
        {visible &&
          vigente.map((c, i) => (
            <Link
              key={c.id}
              id={idOpcion(i)}
              role="option"
              aria-selected={activo === i}
              href={hrefCanto(c.id)}
              tabIndex={-1}
              onMouseEnter={() => setActivo(i)}
              className={`tactil flex h-12 items-center gap-3 border-b border-borde px-3.5 ${
                activo === i ? 'bg-superficie-alta shadow-[inset_3px_0_0_var(--color-acento)]' : ''
              }`}
            >
              <span className="min-w-0 flex-1 truncate text-[15px] text-texto">
                {resaltarCoincidencia(c.titulo, q).map((t, k) =>
                  t.marcado ? (
                    <mark key={k} className="bg-transparent font-bold text-acento">
                      {t.texto}
                    </mark>
                  ) : (
                    <span key={k}>{t.texto}</span>
                  )
                )}
              </span>
              <span className="max-w-[45%] shrink-0 truncate text-[12px] text-texto-tenue">
                {[c.momento, c.tonalidad].filter(Boolean).join(' · ')}
              </span>
            </Link>
          ))}
        {visible && vigente.length > 0 && (
          <Link
            id={idOpcion(vigente.length)}
            role="option"
            aria-selected={activo === vigente.length}
            href={hrefTodos(q)}
            tabIndex={-1}
            onMouseEnter={() => setActivo(vigente.length)}
            className={`tactil flex h-12 items-center px-3.5 text-[15px] font-semibold text-acento ${
              activo === vigente.length ? 'bg-superficie-alta shadow-[inset_3px_0_0_var(--color-acento)]' : ''
            }`}
          >
            Ver todos los resultados →
          </Link>
        )}
      </div>
    </div>
  )
}
