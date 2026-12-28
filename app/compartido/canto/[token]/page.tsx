import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cantoPublico } from '@/lib/datos/enlace-publico'
import { NOMBRE_APP, tituloDe } from '@/lib/marca'
import CantoCompartido from '@/app/compartido/canto-compartido'

/** Nunca en buscadores: el enlace es para quien lo recibe. */
export const metadata: Metadata = {
  title: tituloDe('Canto compartido'),
  robots: { index: false, follow: false },
}

/**
 * El enlace público de un canto, sin cuenta (2026-12-27). Lo abre el director;
 * muestra letra y acordes. Token inventado, apagado o de un canto archivado:
 * la misma página «Este enlace ya no está disponible».
 */
export default async function CantoPublicoPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const canto = await cantoPublico(token)
  if (!canto) notFound()

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-8 pb-10">
      <CantoCompartido {...canto} />
      <p className="mt-10 text-center text-sm text-texto-tenue">Compartido con {NOMBRE_APP}</p>
    </main>
  )
}
