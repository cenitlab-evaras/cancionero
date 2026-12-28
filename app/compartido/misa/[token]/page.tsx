import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { misaPublica } from '@/lib/datos/enlace-publico'
import { fechaLarga } from '@/lib/motores/fecha'
import { NOMBRE_APP, tituloDe } from '@/lib/marca'
import CantoCompartido from '@/app/compartido/canto-compartido'

export const metadata: Metadata = {
  title: tituloDe('Celebración compartida'),
  robots: { index: false, follow: false },
}

/**
 * El enlace público de una misa, sin cuenta (2026-12-27): el programa arriba,
 * con un salto a cada canto, y después cada canto con su letra y sus acordes
 * en el tono que fijó el director. Misa archivada o enlace apagado: «Este
 * enlace ya no está disponible».
 */
export default async function MisaPublicaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const misa = await misaPublica(token)
  if (!misa) notFound()

  const detalles = [misa.fecha ? fechaLarga(misa.fecha) : null, misa.lugar].filter(Boolean).join(' · ')

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-8 pb-10">
      <p className="text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">Celebración</p>
      <h1 className="titulo-libro mt-1 text-[2rem] leading-tight text-balance break-words">{misa.nombre}</h1>
      {detalles && <p className="mt-1 text-sm text-texto-tenue">{detalles}</p>}

      {misa.cantos.length === 0 ? (
        <p className="mt-6 text-base text-texto-tenue">Esta celebración todavía no tiene cantos.</p>
      ) : (
        <>
          <ol className="mt-6 border-t border-borde" aria-label="Programa">
            {misa.cantos.map((c, i) => (
              <li key={i} className="border-b border-borde">
                <a href={`#canto-${i + 1}`} className="tactil flex min-h-12 items-center gap-3 py-2">
                  <span className="w-28 shrink-0 text-[12px] font-bold tracking-[0.08em] text-texto-tenue uppercase">
                    {c.momento}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-texto">{c.titulo}</span>
                </a>
              </li>
            ))}
          </ol>

          {misa.cantos.map((c, i) => (
            <section key={i} id={`canto-${i + 1}`} className="mt-10 scroll-mt-4 border-t border-borde pt-6">
              <p className="text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">{c.momento}</p>
              {c.cifrado ? (
                <div className="mt-1">
                  <CantoCompartido
                    nivel="h2"
                    titulo={c.titulo}
                    tonalidad={c.tonalidad}
                    cejilla={c.cejilla}
                    cifrado={c.cifrado}
                    transposicion={c.transposicion ?? 0}
                  />
                </div>
              ) : (
                <>
                  <h2 className="mt-1 text-[1.375rem] leading-tight font-bold text-texto">{c.titulo}</h2>
                  <p className="mt-2 text-sm text-texto-tenue">Este canto ya no está disponible.</p>
                </>
              )}
            </section>
          ))}
        </>
      )}

      <p className="mt-10 text-center text-sm text-texto-tenue">Compartido con {NOMBRE_APP}</p>
    </main>
  )
}
