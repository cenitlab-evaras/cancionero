'use client'

import { useOptimistic, useState, useSyncExternalStore, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  activarEnlace,
  compartirConCoro,
  compartirConPersona,
  dejarDeCompartir,
  revocarEnlace,
} from '../acciones'

/**
 * El panel «Compartir» del dueño: con el coro, con personas del coro y por
 * enlace. Las tres se combinan. Compartir es solo para leer.
 */
export default function Compartir({
  cancioneroId,
  compartidoCoro,
  token,
  miembros,
  elegidos,
}: {
  cancioneroId: string
  compartidoCoro: boolean
  token: string | null
  miembros: { perfilId: string; nombre: string | null }[]
  elegidos: string[]
}) {
  const router = useRouter()
  const [pendiente, empezar] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // Optimistas: la casilla cambia al tocarla; si la acción falla, vuelve.
  const [conCoro, setConCoro] = useOptimistic(compartidoCoro)
  const [elegidosOpt, setElegidos] = useOptimistic(elegidos)
  const marcados = new Set(elegidosOpt)

  function correr(accion: () => Promise<{ ok: boolean; error?: string }>, optimista?: () => void) {
    setError(null)
    setAviso(null)
    empezar(async () => {
      optimista?.()
      const r = await accion()
      if (!r.ok) setError(r.error ?? 'No pudimos guardar el cambio.')
      router.refresh()
    })
  }

  // El origen solo existe en el navegador; en el servidor, la ruta sola.
  const origen = useSyncExternalStore(sinSuscripcion, () => window.location.origin, () => '')
  const enlace = token ? `${origen}/c/${token}` : null

  async function copiar() {
    if (!enlace) return
    try {
      await navigator.clipboard.writeText(enlace)
      setAviso('Enlace copiado.')
    } catch {
      setAviso('No pudimos copiarlo: selecciónalo y cópialo a mano.')
    }
  }

  return (
    <section className={`mt-8 border-t border-borde pt-5 ${pendiente ? 'opacity-60' : ''}`} aria-labelledby="titulo-compartir">
      <h2 id="titulo-compartir" className="text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
        Compartir
      </h2>
      <p className="mt-1 max-w-prose text-sm text-texto-tenue">Quien lo recibe solo puede leerlo; los cambios los haces tú.</p>

      <label className="tactil mt-3 flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={conCoro}
          disabled={pendiente}
          onChange={(e) => {
            const valor = e.target.checked
            correr(() => compartirConCoro({ id: cancioneroId, compartido: valor }), () => setConCoro(valor))
          }}
          className="size-5 shrink-0 accent-[var(--color-acento)]"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-texto">Con todo el coro</span>
          <span className="block text-[13px] text-texto-tenue">Aparece en «Cancioneros del coro».</span>
        </span>
      </label>

      <details className="mt-2 border-t border-borde">
        <summary className="tactil flex min-h-11 cursor-pointer items-center gap-2 py-2 text-[15px] font-semibold text-texto">
          Con personas del coro
          <span className="font-normal text-texto-tenue">· {marcados.size}</span>
        </summary>
        {miembros.length === 0 ? (
          <p className="pb-2 text-sm text-texto-tenue">No hay otras personas en tu coro.</p>
        ) : (
          <ul className="pb-2">
            {miembros.map((m) => (
              <li key={m.perfilId}>
                <label className="tactil flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={marcados.has(m.perfilId)}
                    disabled={pendiente}
                    onChange={(e) => {
                      const valor = e.target.checked
                      correr(
                        () => compartirConPersona({ id: cancioneroId, perfilId: m.perfilId, compartido: valor }),
                        () => setElegidos(valor ? [...elegidosOpt, m.perfilId] : elegidosOpt.filter((x) => x !== m.perfilId))
                      )
                    }}
                    className="size-5 shrink-0 accent-[var(--color-acento)]"
                  />
                  <span className="min-w-0 flex-1 truncate text-[15px] text-texto">{m.nombre ?? 'Sin nombre'}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </details>

      <div className="mt-2 border-t border-borde pt-3">
        <p className="text-[15px] font-semibold text-texto">Enlace para cualquiera</p>
        <p className="mt-0.5 max-w-prose text-[13px] text-texto-tenue">
          Sin cuenta se ve el programa. La letra, sin acordes, solo de los cantos que el director marcó como «letra
          pública»; los demás dicen «Letra disponible en la app».
        </p>
        {enlace ? (
          <>
            <input
              readOnly
              value={enlace}
              aria-label="Enlace público del cancionero"
              onFocus={(e) => e.currentTarget.select()}
              className="mt-2 h-11 w-full min-w-0 rounded-lg border border-borde-fuerte bg-superficie px-3 font-cifrado text-sm text-texto"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copiar}
                className="tactil inline-flex min-h-11 items-center rounded-xl border border-borde-fuerte bg-superficie px-4 text-sm font-semibold text-texto hover:bg-superficie-alta"
              >
                Copiar
              </button>
              <button
                type="button"
                disabled={pendiente}
                onClick={() => correr(() => revocarEnlace({ id: cancioneroId }))}
                className="tactil inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-peligro hover:bg-superficie"
              >
                Revocar
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            disabled={pendiente}
            onClick={() => correr(() => activarEnlace({ id: cancioneroId }))}
            className="tactil mt-2 inline-flex min-h-11 items-center rounded-xl border border-borde-fuerte bg-superficie px-4 text-sm font-semibold text-texto hover:bg-superficie-alta"
          >
            Crear enlace
          </button>
        )}
      </div>

      <p role="status" className="mt-2 min-h-5 text-sm">
        {error ? <span className="text-peligro">{error}</span> : aviso ? <span className="text-texto-tenue">{aviso}</span> : null}
      </p>
    </section>
  )
}

const sinSuscripcion = () => () => {}

/** El director saca del coro un cancionero ajeno. No lo borra ni lo edita. */
export function DejarDeCompartir({ cancioneroId }: { cancioneroId: string }) {
  const router = useRouter()
  const [pendiente, empezar] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="mt-8 border-t border-borde pt-5">
      <p className="max-w-prose text-sm text-texto-tenue">
        Como director, puedes sacarlo de «Cancioneros del coro». Sigue siendo de quien lo armó.
      </p>
      <button
        type="button"
        disabled={pendiente}
        onClick={() =>
          empezar(async () => {
            const r = await dejarDeCompartir({ id: cancioneroId })
            if (!r.ok) setError(r.error)
            else router.push('/cancioneros')
          })
        }
        className="tactil mt-2 inline-flex min-h-11 items-center rounded-xl border border-borde-fuerte bg-superficie px-4 text-sm font-semibold text-peligro hover:bg-superficie-alta disabled:opacity-50"
      >
        Dejar de compartir con el coro
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-peligro">
          {error}
        </p>
      )}
    </div>
  )
}
