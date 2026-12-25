'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { IconoSeguir } from '@/app/componentes/iconos'
import BotonFavorito from '@/app/favoritas/boton-favorito'
import { TOPE_INICIAL_LISTA, siguienteTope, topeRecordado } from '@/lib/motores/lista-progresiva'

export type FilaBuscar = {
  id: string
  titulo: string
  momento: string | null
  tonalidad: string | null
  anclado: boolean
}

export type BloqueBuscar = { momento: string | null; filas: FilaBuscar[] }

/**
 * La lista de Buscar, pintada por tramos (2026-12-25).
 *
 * Antes la página armaba en el servidor las ~520 filas completas: 1,4 MB de
 * HTML por visita. Ahora el servidor manda solo los datos y aquí se pintan las
 * primeras TOPE_INICIAL_LISTA; al acercarse al final se suman más. El tope se
 * guarda por URL en sessionStorage para que el ← del navegador vuelva a la fila.
 */
export default function ListaCantos({
  bloques,
  q,
  agrupar,
  clave,
}: {
  bloques: BloqueBuscar[]
  q: string
  agrupar: boolean
  /** Identifica esta vista (filtro + búsqueda) para recordar el tope. */
  clave: string
}) {
  const total = bloques.reduce((n, b) => n + b.filas.length, 0)

  const [tope, setTope] = useState(() => Math.min(total, TOPE_INICIAL_LISTA))
  const centinela = useRef<HTMLLIElement | null>(null)

  // Restaurar el tope de esta URL (solo en el navegador, después de hidratar).
  // En el cuadro siguiente: el primer render tiene que coincidir con el HTML
  // del servidor (TOPE_INICIAL_LISTA) para no romper la hidratación.
  // Si se volvió desde un canto tocado aquí, se reaplica su posición cuando las
  // filas ya existen: el navegador la restaura antes, con solo el primer tramo.
  useEffect(() => {
    let segundo = 0
    const primero = requestAnimationFrame(() => {
      setTope(topeRecordado(sessionStorage.getItem(clave), total))
      const y = Number(sessionStorage.getItem(`${clave}:y`))
      sessionStorage.removeItem(`${clave}:y`)
      if (y > 0) segundo = requestAnimationFrame(() => window.scrollTo(0, y))
    })
    return () => {
      cancelAnimationFrame(primero)
      cancelAnimationFrame(segundo)
    }
  }, [clave, total])

  const recordarPosicion = () => sessionStorage.setItem(`${clave}:y`, String(Math.round(window.scrollY)))

  useEffect(() => {
    if (tope > TOPE_INICIAL_LISTA) sessionStorage.setItem(clave, String(tope))
  }, [clave, tope])

  useEffect(() => {
    const el = centinela.current
    if (!el || tope >= total) return
    const obs = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) setTope((t) => siguienteTope(t, total))
      },
      { rootMargin: '800px 0px' }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [tope, total])

  // Cuántas filas de cada bloque entran en el tope (sin mutar durante el render).
  const visiblesPorBloque = bloques.reduce<number[]>((acc, b) => {
    const usadas = acc.reduce((n, x) => n + x, 0)
    acc.push(Math.max(0, Math.min(b.filas.length, tope - usadas)))
    return acc
  }, [])

  return (
    <>
      {bloques.map((bloque, i) => {
        if (visiblesPorBloque[i] === 0) return null
        const filas = bloque.filas.slice(0, visiblesPorBloque[i])
        return (
          <section key={bloque.momento ?? 'todos'}>
            {bloque.momento && agrupar && (
              <h3 className="mt-2 text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
                {bloque.momento}
              </h3>
            )}
            <ul className={bloque.momento ? '' : 'mt-1'}>
              {filas.map((f) => (
                <FilaCanto key={f.id} fila={f} q={q} mostrarMomento={!agrupar} alTocar={recordarPosicion} />
              ))}
            </ul>
          </section>
        )
      })}
      {tope < total && (
        <ul aria-hidden="true">
          <li ref={centinela} className="py-4 text-center text-[13px] text-texto-tenue">
            Cargando más cantos…
          </li>
        </ul>
      )}
    </>
  )
}

function FilaCanto({
  fila,
  q,
  mostrarMomento,
  alTocar,
}: {
  fila: FilaBuscar
  q: string
  mostrarMomento: boolean
  alTocar: () => void
}) {
  const href = `/repertorio/${fila.id}?desde=buscar${q ? `&q=${encodeURIComponent(q)}` : ''}`
  return (
    <li className="border-b border-borde last:border-0">
      <div className="flex items-center gap-2">
        <Link href={href} onClick={alTocar} className="tactil flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left">
          <span className="min-w-0 flex-1">
            {mostrarMomento && fila.momento && (
              <span className="block text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
                {fila.momento}
              </span>
            )}
            <span className="block truncate text-[16.5px] leading-tight font-bold tracking-[-0.01em] text-texto">
              {fila.titulo}
            </span>
          </span>
          <span className="shrink-0 font-mono text-[13.5px] font-semibold text-acorde">
            {fila.tonalidad ?? '—'}
          </span>
          <IconoSeguir tamano={16} className="shrink-0 text-texto-tenue" />
        </Link>
        <BotonFavorito cantoId={fila.id} anclado={fila.anclado} />
      </div>
    </li>
  )
}
