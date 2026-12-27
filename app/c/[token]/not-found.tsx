import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Enlace no disponible'), robots: { index: false, follow: false } }

/**
 * Token inventado, revocado o de alguien que ya no está en el coro: siempre lo
 * mismo, sin decir si existió.
 */
export default function EnlaceNoDisponible() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pt-10 pb-10">
      <h1 className="titulo-pantalla leading-tight">Este enlace ya no está disponible.</h1>
      <p className="mt-2 max-w-prose text-base text-texto-tenue">
        Pídele a quien te lo mandó que lo vuelva a compartir.
      </p>
    </main>
  )
}
