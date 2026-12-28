'use client'

import { useState, useTransition } from 'react'
import { BotonIcono } from '@/app/componentes/boton-icono'
import { Hoja } from '@/app/componentes/hoja-tamano'
import { IconoCompartir } from '@/app/componentes/iconos'
import { abrirEnlacePublico, apagarEnlacePublico } from './acciones'

/**
 * «Compartir» un canto o una misa (2026-12-27, plan de mejora, paso 2).
 *
 * Para todos: «Enviar a alguien del coro» comparte el enlace de siempre (pide
 * cuenta). Solo el director ve además «Enlace para cualquiera»: letra y
 * acordes sin cuenta, que puede crear, copiar y apagar. Usa el menú del
 * teléfono (Web Share) y, si no hay, copia el enlace.
 */
export default function BotonCompartir({
  tipo,
  id,
  titulo,
  rutaInterna,
  puedeEnlacePublico,
  tokenInicial,
}: {
  tipo: 'canto' | 'misa'
  id: string
  titulo: string
  /** La ruta dentro de la app, p. ej. `/repertorio/<id>`. */
  rutaInterna: string
  /** Solo el director: crear y apagar el enlace público. */
  puedeEnlacePublico: boolean
  /** El token vivo, si ya hay enlace (solo lo recibe el director). */
  tokenInicial: string | null
}) {
  const [abierto, setAbierto] = useState(false)
  const [token, setToken] = useState(tokenInicial)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [pendiente, iniciar] = useTransition()

  const origen = typeof window === 'undefined' ? '' : window.location.origin
  const interno = `${origen}${rutaInterna}`
  const publico = token ? `${origen}/compartido/${tipo}/${token}` : null
  const queEs = tipo === 'canto' ? 'el canto' : 'la celebración'

  function enviar(url: string) {
    setAviso(null)
    const copiar = () =>
      navigator.clipboard
        .writeText(url)
        .then(() => setAviso({ tipo: 'ok', texto: 'Enlace copiado.' }))
        .catch(() => setAviso({ tipo: 'error', texto: 'No se pudo copiar el enlace.' }))
    // Dentro del toque: Web Share exige un gesto del usuario.
    if (typeof navigator.share === 'function') {
      navigator.share({ title: titulo, url }).catch((e: unknown) => {
        if ((e as { name?: string })?.name !== 'AbortError') copiar()
      })
    } else {
      copiar()
    }
  }

  function crear() {
    setAviso(null)
    iniciar(async () => {
      const r = await abrirEnlacePublico({ tipo, id })
      if (!r.ok) setAviso({ tipo: 'error', texto: r.error })
      else setToken(r.token)
    })
  }

  function apagar() {
    setAviso(null)
    iniciar(async () => {
      const r = await apagarEnlacePublico({ tipo, id })
      if (!r.ok) setAviso({ tipo: 'error', texto: r.error })
      else {
        setToken(null)
        setAviso({ tipo: 'ok', texto: 'Enlace apagado: ya no abre.' })
      }
    })
  }

  const boton =
    'tactil inline-flex min-h-11 items-center rounded-xl border border-borde-fuerte bg-superficie px-4 text-sm font-semibold text-texto hover:bg-superficie-alta disabled:opacity-60'

  return (
    <>
      <BotonIcono
        etiqueta={tipo === 'canto' ? 'Compartir el canto' : 'Compartir la celebración'}
        aria-expanded={abierto}
        onClick={() => {
          // Sin enlace público que ofrecer, va directo al menú del teléfono.
          if (!puedeEnlacePublico) enviar(interno)
          else setAbierto(true)
        }}
      >
        <IconoCompartir />
      </BotonIcono>
      {/* Sin hoja (miembros), el aviso «Enlace copiado» flota un momento. */}
      {!puedeEnlacePublico && aviso && (
        <p
          role="status"
          className="fixed bottom-28 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-borde-fuerte bg-superficie-alta px-3 py-2 text-sm text-texto shadow-lg"
          onAnimationEnd={() => setAviso(null)}
          style={{ animation: 'desvanecer 2.4s ease-in forwards' }}
        >
          {aviso.texto}
        </p>
      )}

      {puedeEnlacePublico && (
        <Hoja abierto={abierto} onCerrar={() => setAbierto(false)} titulo={`Compartir ${queEs}`}>
          <div className={pendiente ? 'opacity-60' : ''}>
            <p className="text-[15px] font-semibold text-texto">Con alguien del coro</p>
            <p className="mt-0.5 text-[13px] text-texto-tenue">Lo abre con su cuenta.</p>
            <button type="button" onClick={() => enviar(interno)} className={`${boton} mt-2`}>
              Enviar enlace
            </button>

            <div className="mt-5 border-t border-borde pt-4">
              <p className="text-[15px] font-semibold text-texto">Enlace para cualquiera</p>
              <p className="mt-0.5 max-w-prose text-[13px] text-texto-tenue">
                Sin cuenta, con letra y acordes. Solo para leer. Lo puedes apagar cuando quieras.
              </p>
              {publico ? (
                <>
                  <input
                    readOnly
                    value={publico}
                    aria-label={`Enlace público de ${queEs}`}
                    onFocus={(e) => e.currentTarget.select()}
                    className="mt-2 h-11 w-full min-w-0 rounded-lg border border-borde-fuerte bg-superficie px-3 font-cifrado text-sm text-texto"
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={() => enviar(publico)} className={boton}>
                      Enviar enlace público
                    </button>
                    <button
                      type="button"
                      onClick={apagar}
                      disabled={pendiente}
                      className="tactil inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-peligro hover:bg-superficie disabled:opacity-60"
                    >
                      Apagar
                    </button>
                  </div>
                </>
              ) : (
                <button type="button" onClick={crear} disabled={pendiente} className={`${boton} mt-2`}>
                  Crear enlace público
                </button>
              )}
            </div>

            <p role="status" className="mt-3 min-h-5 text-sm">
              {aviso && (
                <span className={aviso.tipo === 'error' ? 'text-peligro' : 'text-texto-tenue'}>{aviso.texto}</span>
              )}
            </p>
          </div>
        </Hoja>
      )}
    </>
  )
}
