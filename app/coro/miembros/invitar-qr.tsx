'use client'

import { useState, useTransition } from 'react'
import { anularQr, crearQr } from './acciones-qr'
import TituloSeccion from '@/app/componentes/titulo-seccion'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'
import type { QrDeLista } from '@/lib/datos/invitaciones-qr'

const ETIQUETA: Record<QrDeLista['estado'], string> = {
  pendiente: 'QR pendiente',
  usado: 'Entró con QR',
  vencido: 'QR vencido',
  anulado: 'QR anulado',
}

/**
 * Invitar con un QR personal (2026-12-24): el director escribe el nombre, la
 * app muestra un QR solo para esa persona. La imagen existe solo ahora: la
 * base guarda el hash del código.
 */
export default function InvitarConQr({ qrs }: { qrs: QrDeLista[] }) {
  const [nombre, setNombre] = useState('')
  const [hecho, setHecho] = useState<{ enlace: string; imagen: string; nombre: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()

  const compartir = async () => {
    if (!hecho) return
    const texto = `${hecho.nombre}, te invito al coro en CantaCenit. Abre este enlace para entrar:`
    if (navigator.share) {
      await navigator.share({ title: 'CantaCenit', text: texto, url: hecho.enlace }).catch(() => {})
    } else {
      await navigator.clipboard?.writeText(`${texto} ${hecho.enlace}`)
      setError('Enlace copiado.')
    }
  }

  return (
    <section className="mt-6">
      <TituloSeccion>Invitar con QR</TituloSeccion>
      <div className="mt-2 rounded-[18px] border border-borde bg-superficie p-4">
        {hecho ? (
          <div className="flex flex-col items-center text-center">
            <p className="text-[15px] font-bold text-texto">QR para {hecho.nombre}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL generada al momento */}
            <img src={hecho.imagen} alt={`QR de invitación para ${hecho.nombre}`} className="mt-3 w-full max-w-64 rounded-xl bg-white p-2" />
            <p className="mt-2 max-w-prose text-[12.5px] text-texto-tenue">
              Que lo escanee con la cámara. Sirve una vez y vence en 7 días.
            </p>
            <div className="mt-3 flex w-full gap-2">
              <button type="button" onClick={compartir} className={clasesBotonIcono('lleno', 'min-h-11 flex-1 text-[15px]')}>
                Compartir
              </button>
              <a
                href={hecho.imagen}
                download={`qr-${hecho.nombre.replace(/\s+/g, '-').toLowerCase()}.png`}
                className={clasesBotonIcono('borde', 'min-h-11 flex-1 text-[15px]')}
              >
                Descargar
              </a>
            </div>
            <button
              type="button"
              onClick={() => {
                setHecho(null)
                setError(null)
              }}
              className="tactil mt-2 min-h-11 text-[14px] font-bold text-acento"
            >
              Invitar a otra persona
            </button>
          </div>
        ) : (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              setError(null)
              empezar(async () => {
                const r = await crearQr(nombre)
                if (r.ok) {
                  setHecho(r)
                  setNombre('')
                } else setError(r.error)
              })
            }}
          >
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre (ej. María José, contralto)"
              aria-label="Nombre de la persona a invitar"
              maxLength={80}
              disabled={pendiente}
              className="tactil min-w-0 flex-1 rounded-[14px] border border-borde-fuerte bg-superficie px-3.5 text-base placeholder:text-texto-tenue focus:border-acento disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={pendiente || nombre.trim() === ''}
              className={clasesBotonIcono('lleno', 'min-h-12 w-full text-[15px]')}
            >
              {pendiente ? 'Creando…' : 'Crear QR'}
            </button>
            <p className="max-w-prose text-[12.5px] leading-relaxed text-texto-tenue">
              Un QR por persona: al escanearlo crea su cuenta y queda como miembro, sin correo de
              confirmación.
            </p>
          </form>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-texto-tenue">
            {error}
          </p>
        )}
      </div>

      {qrs.length > 0 && (
        <ul className="mt-3">
          {qrs.map((q) => (
            <FilaQr key={q.id} qr={q} />
          ))}
        </ul>
      )}
    </section>
  )
}

function FilaQr({ qr }: { qr: QrDeLista }) {
  const [pendiente, empezar] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const fecha = qr.usadaEn ? new Date(qr.usadaEn).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }) : null
  return (
    <li className="flex items-center gap-3 border-b border-borde py-2.5 last:border-b-0">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-texto">{qr.nombre}</span>
        <span className={`block text-[12.5px] ${qr.estado === 'usado' ? 'text-exito' : 'text-texto-tenue'}`}>
          {ETIQUETA[qr.estado]}
          {fecha ? ` el ${fecha}` : ''}
        </span>
        {error && <span className="block text-[12px] text-peligro">{error}</span>}
      </span>
      {qr.estado === 'pendiente' && (
        <button
          type="button"
          disabled={pendiente}
          onClick={() =>
            empezar(async () => {
              const r = await anularQr(qr.id)
              setError(r.ok ? null : r.error)
            })
          }
          className="tactil min-h-9 rounded-full border border-borde-fuerte px-3 text-[12px] font-bold text-texto-tenue"
        >
          Anular
        </button>
      )}
    </li>
  )
}
