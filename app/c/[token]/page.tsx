import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cancioneroPublico } from '@/lib/datos/cancionero-publico'
import { NOMBRE_APP, tituloDe } from '@/lib/marca'

/** Nunca en buscadores: el enlace es para quien lo recibe. */
export const metadata: Metadata = {
  title: tituloDe('Cancionero'),
  robots: { index: false, follow: false },
}

/**
 * El enlace público de un cancionero, sin cuenta (2026-12-25).
 *
 * Solo el programa: título del cancionero y, por canto, su rótulo y su título.
 * La letra —nunca acordes, diagramas ni nombres de personas— solo de los cantos
 * marcados «letra pública» por el director; el resto dice «Letra disponible en
 * la app». Sin cabecera ni barra de la app. Token inventado, revocado o de
 * alguien que dejó el coro: la misma página «Este enlace ya no está
 * disponible», sin pista de si existió.
 */
export default async function CancioneroPublicoPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const cancionero = await cancioneroPublico(token)
  if (!cancionero) notFound()

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-8 pb-10">
      <p className="text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">Cancionero</p>
      <h1 className="titulo-libro mt-1 text-[2rem] leading-tight text-balance break-words">{cancionero.titulo}</h1>

      {cancionero.programa.length === 0 ? (
        <p className="mt-6 text-base text-texto-tenue">Este cancionero todavía no tiene cantos.</p>
      ) : (
        <ol className="mt-6 border-t border-borde">
          {cancionero.programa.map((c, i) => (
            <li key={i} className="border-b border-borde py-5">
              {c.rotulo && <p className="text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">{c.rotulo}</p>}
              <h2 className="mt-0.5 text-[1.25rem] leading-tight font-bold break-words text-texto">
                <span className="mr-2 text-texto-tenue tabular-nums">{i + 1}.</span>
                {c.titulo}
              </h2>
              {c.letra ? (
                <p className="mt-3 text-[17px] leading-relaxed break-words whitespace-pre-line text-texto">{c.letra}</p>
              ) : (
                <p className="mt-2 text-sm text-texto-tenue">Letra disponible en la app</p>
              )}
            </li>
          ))}
        </ol>
      )}

      <p className="mt-8 text-center text-sm text-texto-tenue">Hecho con {NOMBRE_APP}</p>
    </main>
  )
}
