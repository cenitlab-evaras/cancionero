import Link from 'next/link'
import type { SesionCantoral } from '@/lib/sesion'
import type { EstadoSolicitud } from '@/lib/datos/solicitudes'
import Cabecera from '@/app/componentes/cabecera'

/** Piezas de servidor que comparten la bandeja y el detalle de solicitudes. */

/** Una respuesta del bot; si quedó como `revisar:`, el texto crudo va marcado. */
export function Respuesta({ r }: { r: { texto: string; revisar: boolean } }) {
  return (
    <>
      {r.texto}
      {r.revisar && <span className="font-bold text-acento"> (revisar)</span>}
    </>
  )
}

const ESTADOS: Record<Exclude<EstadoSolicitud, 'pendiente'>, { texto: string; clases: string }> = {
  aprobada_coro_nuevo: { texto: 'Coro nuevo', clases: 'border-exito/60 text-exito' },
  aprobada_miembro: { texto: 'Miembro', clases: 'border-exito/60 text-exito' },
  descartada: { texto: 'Descartada', clases: 'border-borde-fuerte text-texto-tenue' },
}

export function EtiquetaEstado({ estado }: { estado: EstadoSolicitud }) {
  if (estado === 'pendiente') return null
  const e = ESTADOS[estado]
  return (
    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[12px] font-bold ${e.clases}`}>
      {e.texto}
    </span>
  )
}

/** El portón para quien no es admin (el director incluido). */
export function SinAcceso({
  sesion,
  texto = 'Las solicitudes para entrar al Cancionero las revisa un administrador.',
}: {
  sesion: SesionCantoral
  /** Qué es lo que solo ve un administrador; por defecto, las solicitudes. */
  texto?: string
}) {
  return (
    <>
      <Cabecera sesion={sesion} />
      <main className="mx-auto w-full max-w-2xl px-5 pt-6 pb-10">
        <h1 className="titulo-pantalla leading-tight">No tienes acceso</h1>
        <p className="mt-2 max-w-prose text-sm text-texto-tenue">{texto}</p>
        <Link href="/" className="mt-6 inline-block text-sm text-acento underline underline-offset-2">
          Volver al inicio
        </Link>
      </main>
    </>
  )
}
