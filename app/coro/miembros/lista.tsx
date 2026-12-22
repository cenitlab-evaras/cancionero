'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { quitarMiembro } from '../acciones'
import { reenviarInvitacion, revocarInvitacion } from '@/app/invitaciones/acciones'
import type { PerfilConVinculo } from '@/lib/datos/gobierno'
import type { InvitacionPendiente } from '@/lib/datos/invitaciones'
import type { FichaDeMiembro } from '@/lib/datos/ficha'
import { etiquetaDisponibilidad, etiquetaTesitura } from '@/lib/motores/ficha'
import { resumenDeInvitaciones } from '@/lib/motores/invitacion'
import TituloSeccion from '@/app/componentes/titulo-seccion'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'
import FilaInvitacion from '@/app/componentes/fila-invitacion'
import Invitar from './invitar'

/**
 * Invitar miembros, ver quién está en el coro y quitar a un miembro.
 *
 * No decide nada: las reglas viven en la RLS y en las actions. Acá solo se
 * llama la acción y se muestra el motivo cuando dice que no. Los roles locales
 * ya no se cambian desde esta pantalla: eso es del administrador.
 */
export default function ListaMiembros({
  enElCoro,
  yoId,
  fichas = [],
  invitaciones,
}: {
  enElCoro: PerfilConVinculo[]
  yoId: string
  /* H14 · las fichas van EN la fila de cada quien, no en una lista aparte:
     tenerlas en su propia sección listaba dos veces a la misma gente en la
     misma pantalla. Llega vacío para quien no puede verlas (la matriz decide,
     la RLS hace cumplir). */
  fichas?: FichaDeMiembro[]
  invitaciones: InvitacionPendiente[]
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()
  const resumen = resumenDeInvitaciones(
    invitaciones.length,
    invitaciones.filter((i) => i.vencida).length
  )

  function correr(accion: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null)
    empezar(async () => {
      const r = await accion()
      if (!r.ok) setError(r.error ?? 'No pudimos guardar el cambio.')
      router.refresh()
    })
  }

  // Sin nombre se muestra lo que hay antes de la «@» del correo: es un dato privado
  // y en la captura de un comentario sale tapado (`data-privado`).
  const nombreDe = (p: PerfilConVinculo) => p.nombre || p.email.split('@')[0]
  const rotuloDe = (p: PerfilConVinculo) =>
    p.nombre ? p.nombre : <span data-privado>{nombreDe(p)}</span>

  const fichaDe = new Map(fichas.map((f) => [f.perfilId, f]))

  /** Lo declarado, y solo lo declarado: un «Sin declarar · Sin declarar · —»
      repetido en cada fila es ruido, y el pie ya dice cuántos faltan.
      Cada dato va en su propio trozo y no cosido con puntos medios: son tres
      cosas distintas (rediseño 2026-10-17). */
  function resumenFicha(perfilId: string): string[] {
    const f = fichaDe.get(perfilId)
    if (!f) return []
    return [
      f.tesitura ? etiquetaTesitura(f.tesitura) : null,
      f.disponibilidad ? etiquetaDisponibilidad(f.disponibilidad) : null,
      f.edad === null ? null : `${f.edad} años`,
    ].filter((x): x is string => !!x)
  }

  return (
    <div className={pendiente ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      <Invitar />

      {error && (
        <p role="status" className="mt-4 text-sm text-peligro">
          {error}
        </p>
      )}

      <TituloSeccion
        className="mt-10"
        detalle={String(enElCoro.length)}
        detalleHablado={enElCoro.length === 1 ? '1 persona' : `${enElCoro.length} personas`}
      >
        En el coro
      </TituloSeccion>

      <div className="mt-2 rounded-[18px] border border-borde bg-superficie px-4">
        {enElCoro.map((p, idx) => (
          <div
            key={p.id}
            className={`flex min-h-14 items-center gap-3 py-2.5 ${idx > 0 ? 'border-t border-borde' : ''}`}
          >
            <span
              data-privado={p.nombre ? undefined : ''}
              className={`grid size-10 shrink-0 place-items-center rounded-full font-extrabold ${
                p.id === yoId
                  ? 'bg-acento text-sobre-acento'
                  : 'bg-superficie-alta text-texto-tenue'
              }`}
            >
              {nombreDe(p).slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">
                {rotuloDe(p)}
                {p.id === yoId && <span className="text-sm text-texto-tenue"> (tú)</span>}
              </span>
              <span className="block truncate text-sm text-texto-tenue">
                {p.rolLocal === 'director' ? 'Director' : 'Miembro'}
                {' · '}
                <span data-privado>{p.email}</span>
              </span>
              {resumenFicha(p.id).length > 0 && (
                <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-texto-tenue">
                  {resumenFicha(p.id).map((dato) => (
                    <span key={dato}>{dato}</span>
                  ))}
                  {fichaDe.get(p.id)?.esMenor === true && (
                    /* Se dice, no se deduce: en contexto parroquial tiene
                       consecuencias reales. */
                    <span className="font-medium text-texto">Menor de edad</span>
                  )}
                </span>
              )}
            </span>

            {/* Un director quita MIEMBROS; las filas de director solo las quita
                el admin. A nadie se le ofrece quitarse a sí mismo. */}
            {p.rolLocal === 'miembro' && p.id !== yoId && p.accesoId && (
              <button
                type="button"
                onClick={() => correr(() => quitarMiembro({ accesoId: p.accesoId! }))}
                disabled={pendiente}
                aria-label={`Quitar a ${nombreDe(p)} del coro`}
                className={clasesBotonIcono('borde', 'px-4 text-sm !text-peligro')}
              >
                Quitar
              </button>
            )}
          </div>
        ))}
      </div>

      <TituloSeccion
        className="mt-10"
        detalle={resumen.detalle}
        detalleHablado={resumen.hablado}
      >
        Invitaciones pendientes
      </TituloSeccion>

      {invitaciones.length === 0 ? (
        <p className="mt-2 max-w-prose text-sm text-texto-tenue">
          No hay invitaciones pendientes.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-borde border-t border-borde">
          {invitaciones.map((inv) => (
            <FilaInvitacion
              key={inv.id}
              inv={inv}
              pendiente={pendiente}
              onReenviar={() => correr(() => reenviarInvitacion(inv.id))}
              onRevocar={() => correr(() => revocarInvitacion(inv.id))}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
