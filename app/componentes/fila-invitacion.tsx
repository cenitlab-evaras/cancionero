'use client'

import type { InvitacionPendiente } from '@/lib/datos/invitaciones'
import { fechaEnZona } from '@/lib/motores/fecha'
import { DIAS_DE_VALIDEZ } from '@/lib/motores/invitacion'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

/**
 * «2 de diciembre de 2026»: el día del coro, no el del servidor.
 *
 * `fechaEnZona` fija la zona (`America/Santiago`) y devuelve `YYYY-MM-DD`; así
 * el HTML del servidor y el del cliente dicen lo mismo y no hay desajuste de
 * hidratación a las 21:00, cuando en UTC ya es otro día.
 */
function fechaDeVencimiento(iso: string): string {
  const [anio, mes, dia] = fechaEnZona(new Date(iso)).split('-')
  return `${Number(dia)} de ${MESES[Number(mes) - 1]} de ${anio}`
}

const PILDORA = 'shrink-0 rounded-full border px-2 py-0.5 text-[12px] font-bold'

/**
 * Una invitación sin aceptar, igual en Miembros (director) y en Cuentas y
 * coros (admin) — 2026-12-20.
 *
 * Vencida no es un error sino algo por atender: va en el halo, no en el rojo,
 * que queda solo para Revocar. Y en una vencida la acción principal es
 * Reenviar, que renueva el plazo.
 *
 * El correo se recorta, la fecha no: las píldoras bajan de línea a 360 px antes
 * de que se corte el dato que importa.
 */
export default function FilaInvitacion({
  inv,
  rol,
  coro,
  pendiente,
  onReenviar,
  onRevocar,
}: {
  inv: InvitacionPendiente
  /** Etiqueta del rol invitado; el admin la muestra porque invita directores. */
  rol?: string
  /** Nombre del coro; el admin ve invitaciones de todos. */
  coro?: string
  pendiente: boolean
  onReenviar: () => void
  onRevocar: () => void
}) {
  const plazo = `${inv.vencida ? 'venció' : 'vence'} el ${fechaDeVencimiento(inv.expiraEn)}`

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span data-privado className="max-w-full truncate">
            {inv.email}
          </span>
          {rol && <span className={`${PILDORA} border-borde-fuerte text-texto-tenue`}>{rol}</span>}
          {inv.vencida && <span className={`${PILDORA} border-acento text-acento`}>Vencida</span>}
        </span>
        <span className="block text-sm text-texto-tenue">
          {coro ? `${coro} · ${plazo}` : plazo}
        </span>
        {inv.vencida && (
          <span className="block text-sm text-texto-tenue">
            Reenvíala y el enlace vuelve a valer {DIAS_DE_VALIDEZ} días.
          </span>
        )}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onReenviar}
          disabled={pendiente}
          aria-label={`Reenviar la invitación a ${inv.email}`}
          className={clasesBotonIcono(inv.vencida ? 'lleno' : 'borde', 'px-4 text-sm')}
        >
          Reenviar
        </button>
        <button
          type="button"
          onClick={onRevocar}
          disabled={pendiente}
          aria-label={`Revocar la invitación a ${inv.email}`}
          className={clasesBotonIcono('borde', 'px-4 text-sm !text-peligro')}
        >
          Revocar
        </button>
      </span>
    </li>
  )
}
