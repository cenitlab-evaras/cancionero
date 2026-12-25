'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useOptimistic, useState, useTransition, type ReactNode } from 'react'
import { normalizarSemitonos } from '@/lib/motores/transponer'
import { NOMBRES_TAMANO, presetDePixeles } from '@/lib/motores/tamano-letra'
import { cicloTamano } from '@/lib/motores/lectura-escenario'
import {
  guardarMostrarAcordes,
  guardarTamanoLetra,
  guardarTransposicion,
} from '@/app/repertorio/[cantoId]/acciones'
import { cambiarTono } from '@/app/misas/acciones'
import PanelLectura from '@/app/repertorio/[cantoId]/panel-lectura'
import { EVENTO_CERRAR } from './feedback/disparador-feedback'
import { IconoAgregar, IconoDesplegar, IconoQuitar, IconoSeguir } from './iconos'

/**
 * La barra inferior de la lectura Escenario (Fase 2, 2026-12-16).
 *
 * Delgada y siempre visible, al alcance del pulgar: **Tono −/+**, **Aa** que
 * cicla los presets, **Acordes** (el mismo interruptor de Perfil) y, en la
 * misa, **Siguiente con el nombre del próximo canto**. Reemplaza a la manija
 * del panel y a la vieja barra del lector: el panel de controles (auto-scroll,
 * notación, tema, editar) se abre con su botón «Controles» y NO se desmonta —
 * el auto-scroll sigue corriendo con el panel plegado.
 *
 * Mismas actions y mismas reglas que el viejo `Controles`: el tono se guarda
 * con `guardarTransposicion` (o `cambiarTono` si el director fija el de la
 * misa), el tamaño con `guardarTamanoLetra` y los acordes con
 * `guardarMostrarAcordes`. Todo con `useOptimistic` + `router.refresh()`.
 */
export default function BarraLecturaEscenario({
  cantoId,
  coroId,
  transposicion,
  tonalidad,
  mostrarTono,
  misa,
  tamanoLetra,
  mostrarAcordes,
  siguiente,
  panel,
  principal,
}: {
  cantoId: string
  coroId: string
  /** Semitonos respecto del cifrado guardado. */
  transposicion: number
  /** La tonalidad que se ve, ya nombrada (americana o latina); null = sin declarar. */
  tonalidad: string | null
  /** H11 · Con los acordes apagados el tono no cambia la pantalla: no se muestra. */
  mostrarTono: boolean
  /** H27 · Dentro de una misa, el tono fijado por el director manda. */
  misa?: { misaId: string; filaId: string; fijado: boolean; puedeFijar: boolean }
  /** El tamaño de letra vigente, en px. */
  tamanoLetra: number
  /** H11 · La preferencia de acordes de esta persona. */
  mostrarAcordes: boolean
  /** La fila «Siguiente» con el nombre del próximo canto; `titulo: null` =
   * «Terminar la misa». Sin prop, la fila no se dibuja (lectura del repertorio). */
  siguiente?: { href: string; titulo: string | null }
  /** El contenido del panel de controles, si esta pantalla lo tiene. */
  panel?: ReactNode
  /** Lo primero de la barra (el play del auto-scroll); con panel, el tono pasa al panel. */
  principal?: ReactNode
}) {
  const router = useRouter()
  const [, iniciarTransicion] = useTransition()
  const [tonoOptimista, aplicarTono] = useOptimistic(transposicion)
  const [tamanoOptimista, aplicarTamano] = useOptimistic(tamanoLetra)
  const [acordesOptimista, aplicarAcordes] = useOptimistic(mostrarAcordes)
  const [aviso, setAviso] = useState<string | null>(null)
  const [panelAbierto, setPanelAbierto] = useState(false)

  // «Enviar comentario» (fila del panel) cierra el panel antes de la captura.
  useEffect(() => {
    const alCerrar = () => setPanelAbierto(false)
    window.addEventListener(EVENTO_CERRAR, alCerrar)
    return () => window.removeEventListener(EVENTO_CERRAR, alCerrar)
  }, [])

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 5000)
    return () => clearTimeout(t)
  }, [aviso])

  // H27 · El tono lo fijó el director y quien mira no puede cambiarlo: se
  // muestra, pero sin botones que harían creer que sí.
  const soloVer = !!misa?.fijado && !misa.puedeFijar
  // El director, con el tono fijado: tocar la tonalidad lo quita (vuelve a
  // «cada uno con el suyo»).
  const quitaElDeLaMisa = !!misa?.fijado && misa.puedeFijar
  const enOriginal = tonoOptimista === 0
  const signo = tonoOptimista > 0 ? `+${tonoOptimista}` : `${tonoOptimista}`

  function transponer(nueva: number | null) {
    iniciarTransicion(async () => {
      if (nueva !== null) aplicarTono(nueva)
      const r = misa?.puedeFijar
        ? await cambiarTono({ misaId: misa.misaId, filaId: misa.filaId, transposicion: nueva })
        : await guardarTransposicion({ cantoId, coroId, transposicion: nueva ?? 0 })
      if (!r.ok) setAviso(r.error)
      router.refresh()
    })
  }

  function ciclarTamano() {
    const nuevo = cicloTamano(tamanoOptimista)
    iniciarTransicion(async () => {
      aplicarTamano(nuevo)
      const r = await guardarTamanoLetra(nuevo)
      if (!r.ok) setAviso(r.error)
      router.refresh()
    })
  }

  function alternarAcordes() {
    iniciarTransicion(async () => {
      aplicarAcordes(!acordesOptimista)
      const r = await guardarMostrarAcordes(!acordesOptimista)
      if (!r.ok) setAviso(r.error)
      router.refresh()
    })
  }

  const nombreTamano = NOMBRES_TAMANO[presetDePixeles(tamanoOptimista)]
  const nombreSiguiente = NOMBRES_TAMANO[presetDePixeles(cicloTamano(tamanoOptimista))]

  const tonoEnPanel = principal !== undefined && panel !== undefined
  const bloqueTono = mostrarTono ? (
          <div className="flex min-w-0 flex-1 items-center justify-center gap-0.5">
            {!soloVer && (
              <button
                type="button"
                onClick={() => transponer(normalizarSemitonos(tonoOptimista - 1))}
                aria-label={misa?.puedeFijar ? 'Bajar el tono de la celebración' : 'Bajar un semitono'}
                className="tactil flex size-11 shrink-0 items-center justify-center rounded-lg border border-borde-fuerte bg-superficie text-texto hover:bg-superficie-alta active:bg-borde"
              >
                <IconoQuitar />
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                quitaElDeLaMisa ? transponer(null) : !enOriginal && !soloVer && transponer(0)
              }
              disabled={soloVer || (enOriginal && !quitaElDeLaMisa)}
              aria-label={
                misa?.fijado
                  ? `Tono de la celebración, ${tonalidad ?? signo}${
                      quitaElDeLaMisa ? '. Quitarlo para que cada uno vea el suyo' : ''
                    }`
                  : enOriginal
                    ? `Tonalidad original, ${tonalidad ?? 'sin tonalidad'}`
                    : `En ${tonalidad}, ${signo} semitonos. Volver a la original`
              }
              className="tactil flex min-w-11 flex-col items-center justify-center rounded-lg px-1 disabled:cursor-default"
            >
              <span className="font-cifrado text-lg leading-none font-bold text-acorde">
                {tonalidad ?? (misa?.fijado ? signo : '—')}
              </span>
              <span className="mt-0.5 text-xs leading-none text-texto-tenue">Tono</span>
            </button>

            {!soloVer && (
              <button
                type="button"
                onClick={() => transponer(normalizarSemitonos(tonoOptimista + 1))}
                aria-label={misa?.puedeFijar ? 'Subir el tono de la celebración' : 'Subir un semitono'}
                className="tactil flex size-11 shrink-0 items-center justify-center rounded-lg border border-borde-fuerte bg-superficie text-texto hover:bg-superficie-alta active:bg-borde"
              >
                <IconoAgregar />
              </button>
            )}
          </div>
          ) : null

  return (
    <div data-barra-lectura-escenario className="border-t border-borde bg-fondo pb-[env(safe-area-inset-bottom)]">
      {aviso && (
        <p role="status" className="mx-auto max-w-2xl px-4 pt-1 text-xs text-peligro">
          {aviso}
        </p>
      )}

      {panel !== undefined && (
        <PanelLectura abierto={panelAbierto} onCambio={setPanelAbierto}>
          {/* El tono arriba, junto a Do·Re·Mi; «Enviar comentario» queda al final. */}
          {tonoEnPanel && bloqueTono && <div className="flex px-2 pt-1">{bloqueTono}</div>}
          {panel}
        </PanelLectura>
      )}

      <div className="mx-auto flex w-full max-w-2xl items-center gap-1 px-2 py-1">
        {/* Adelante va lo de leer (feedback del dueño, 2026-12-24): el play del
            auto-scroll y el Aa. El tono baja al panel, junto a Do·Re·Mi. Sin
            `principal` (o sin panel), la barra es la de antes, con el tono. */}
        {tonoEnPanel ? principal : (bloqueTono ?? <span className="flex-1" />)}

        {/* Aa: cicla los tres presets y guarda el píxel del siguiente. */}
        <button
          type="button"
          onClick={ciclarTamano}
          aria-label={`Tamaño de letra, ahora ${nombreTamano}. Tocar para pasar a ${nombreSiguiente}.`}
          className="tactil flex min-h-11 shrink-0 flex-col items-center justify-center rounded-lg border border-borde-fuerte bg-superficie px-2 text-texto hover:bg-superficie-alta active:bg-borde"
        >
          <span className="text-sm leading-none font-bold" aria-hidden>
            Aa
          </span>
          <span className="mt-0.5 text-xs leading-none text-texto-tenue">{nombreTamano}</span>
        </button>

        {/* Acordes: el mismo interruptor marfil de Perfil, compacto. */}
        <button
          type="button"
          role="switch"
          aria-checked={acordesOptimista}
          aria-label="Acordes en la lectura"
          onClick={alternarAcordes}
          className="tactil flex min-h-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-texto"
        >
          <span
            aria-hidden
            className={`relative flex h-5 w-9 shrink-0 items-center rounded-full border px-0.5 transition-colors ${
              acordesOptimista ? 'border-texto bg-texto' : 'border-borde-fuerte bg-superficie'
            }`}
          >
            <span
              className={`size-3.5 rounded-full transition-transform ${
                acordesOptimista ? 'ml-auto bg-fondo' : 'bg-texto-tenue'
              }`}
            />
          </span>
          <span className="text-xs leading-none text-texto-tenue">Acordes</span>
        </button>

        {/* La manija «Controles»: abre el panel sin desmontarlo. */}
        {panel !== undefined && (
          <button
            type="button"
            data-panel-toggle
            onClick={() => setPanelAbierto((a) => !a)}
            aria-expanded={panelAbierto}
            aria-controls="panel-controles-lectura"
            aria-label={panelAbierto ? 'Ocultar los controles del canto' : 'Mostrar los controles del canto'}
            className="tactil flex size-11 shrink-0 items-center justify-center rounded-lg text-texto-tenue hover:bg-superficie hover:text-texto active:bg-superficie-alta"
          >
            <IconoDesplegar
              className={`transition-transform duration-150 motion-reduce:transition-none ${
                panelAbierto ? 'rotate-180' : ''
              }`}
            />
          </button>
        )}
      </div>

      {siguiente && (
        <Link
          href={siguiente.href}
          className="tactil mx-auto flex h-11 w-full max-w-2xl items-center gap-2 border-t border-borde px-4"
        >
          {siguiente.titulo ? (
            <>
              <span className="shrink-0 text-xs text-texto-tenue">Siguiente</span>
              <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-texto">
                {siguiente.titulo}
              </span>
            </>
          ) : (
            <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-texto">
              Terminar la celebración
            </span>
          )}
          <IconoSeguir className="shrink-0 text-texto-tenue" />
        </Link>
      )}
    </div>
  )
}
