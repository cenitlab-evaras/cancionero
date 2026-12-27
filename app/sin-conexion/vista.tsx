'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { CLAVE_SIN_CONEXION } from '@/lib/motores/sin-conexion'
import { CLAVE_CANCIONEROS_SIN_CONEXION } from '@/lib/motores/cancionero'
import { cancionerosGuardados, misasGuardadas } from '@/lib/sin-conexion-almacen'
import { fechaLarga } from '@/lib/motores/fecha'
import { americanaALatina } from '@/lib/motores/notacion-latina'
import Cifrado from '@/app/componentes/cifrado'
import { IconoSinSenal } from '@/app/componentes/iconos'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'

/** Lo guardado cambia en otra pestaña o al volver la misa: se escucha `storage`. */
function suscribir(aviso: () => void) {
  window.addEventListener('storage', aviso)
  return () => window.removeEventListener('storage', aviso)
}
const leer = () => {
  try {
    return localStorage.getItem(CLAVE_SIN_CONEXION)
  } catch {
    return null
  }
}
const leerCancioneros = () => {
  try {
    return localStorage.getItem(CLAVE_CANCIONEROS_SIN_CONEXION)
  } catch {
    return null
  }
}

/** Lo que se lee sin señal: una celebración o un cancionero, con la misma forma. */
type Lectura = {
  clave: string
  /** El botón para elegirla cuando hay varias. */
  etiqueta: string
  titulo: string
  detalle: string | null
  guardadaEn: string
  aviso: string
  mostrarAcordes: boolean
  latina: boolean
  tamanoLetra: number
  cantos: { filaId: string; titulo: string; momento: string | null; autor: string | null; tono: string | null; cifrado: string }[]
}

const DIA = new Intl.DateTimeFormat('es-CL', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'America/Santiago',
})
const HORA = new Intl.DateTimeFormat('es-CL', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Santiago',
})
/** «el martes 22 de diciembre a las 20:33». */
function cuando(iso: string) {
  const d = new Date(iso)
  return `el ${DIA.format(d).replace(',', '')} a las ${HORA.format(d)}`
}

/**
 * La misa guardada, para leer sin señal (piloto, P17). El service worker sirve
 * esta página cuando otra no carga; acá no hay sesión ni servidor: todo sale
 * del teléfono. Los cantos van uno tras otro, con un índice arriba para saltar.
 */
export default function VistaSinConexion() {
  // En el servidor (y en el primer pintado) no hay almacenamiento: `undefined`.
  const crudo = useSyncExternalStore(suscribir, leer, () => undefined)
  const crudoCancioneros = useSyncExternalStore(suscribir, leerCancioneros, () => undefined)
  const guardadas = useMemo<Lectura[] | null>(() => {
    if (crudo === undefined || crudoCancioneros === undefined) return null
    const misas: Lectura[] = misasGuardadas(crudo).map((m) => ({
      clave: `m:${m.misaId}`,
      etiqueta: fechaLarga(m.fecha),
      titulo: m.nombre,
      detalle: [fechaLarga(m.fecha), m.lugar].filter(Boolean).join(' · '),
      guardadaEn: m.guardadaEn,
      aviso: 'Si el director cambió algo después, lo verás al volver la señal.',
      mostrarAcordes: m.mostrarAcordes,
      latina: m.latina,
      tamanoLetra: m.tamanoLetra,
      cantos: m.cantos,
    }))
    // 2026-12-25 · Los cancioneros personales guardados, después de las celebraciones.
    const cancioneros: Lectura[] = cancionerosGuardados(crudoCancioneros).map((c) => ({
      clave: `c:${c.cancioneroId}`,
      etiqueta: c.titulo,
      titulo: c.titulo,
      detalle: 'Cancionero',
      guardadaEn: c.guardadoEn,
      aviso: 'Si cambió después, lo verás al volver la señal.',
      mostrarAcordes: c.mostrarAcordes,
      latina: c.latina,
      tamanoLetra: c.tamanoLetra,
      cantos: c.cantos.map((k) => ({ ...k, momento: k.rotulo, autor: null })),
    }))
    return [...misas, ...cancioneros]
  }, [crudo, crudoCancioneros])
  const [elegida, setElegida] = useState<string | null>(null)

  if (guardadas === null) return null

  const misa = guardadas.find((m) => m.clave === elegida) ?? guardadas[0]
  const nombrar = (acorde: string) => (misa?.latina ? americanaALatina(acorde) : acorde)

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 pb-16">
      <div className="sticky top-0 z-(--z-cabecera) flex items-center gap-2 border-b border-borde bg-fondo px-4 py-2">
        <IconoSinSenal tamano={20} className="shrink-0 text-texto-tenue" />
        <p className="min-w-0 flex-1 text-sm text-texto-tenue">
          Sin conexión{misa ? ' · lo guardado en este teléfono' : ''}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className={clasesBotonIcono('borde', 'px-3 text-sm')}
        >
          Reintentar
        </button>
      </div>

      {!misa ? (
        <div className="px-4 pt-8">
          <h1 className="titulo-pantalla leading-tight">No hay señal</h1>
          <p className="mt-2 max-w-prose text-texto-tenue">
            Este teléfono no tiene ninguna celebración ni cancionero guardado. La próxima vez, abre la
            celebración del domingo o tu cancionero con señal: queda listo para leerlo sin conexión.
          </p>
        </div>
      ) : (
        <>
          <div className="px-4 pt-4">
            {guardadas.length > 1 && (
              <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Lo guardado en este teléfono">
                {guardadas.map((m) => (
                  <button
                    key={m.clave}
                    type="button"
                    aria-pressed={m.clave === misa.clave}
                    onClick={() => setElegida(m.clave)}
                    className={clasesBotonIcono(
                      m.clave === misa.clave ? 'activo' : 'borde',
                      'max-w-full px-3 text-sm'
                    )}
                  >
                    <span className="truncate">{m.etiqueta}</span>
                  </button>
                ))}
              </div>
            )}
            <h1 className="titulo-pantalla leading-tight text-balance break-words">{misa.titulo}</h1>
            {misa.detalle && <p className="mt-1 text-base text-texto-tenue">{misa.detalle}</p>}
            <p className="mt-1 text-sm text-texto-tenue">
              Guardado {cuando(misa.guardadaEn)}. {misa.aviso}
            </p>
            {misa.cantos.length === 0 && (
              <p className="mt-4 text-sm text-texto-tenue">Este cancionero todavía no tiene cantos.</p>
            )}

            {misa.cantos.length > 0 && (
            <nav aria-label="Cantos" className="mt-4">
              <ol className="divide-y divide-borde border-y border-borde">
                {misa.cantos.map((c) => (
                  <li key={c.filaId}>
                    <a
                      href={`#canto-${c.filaId}`}
                      className="tactil flex min-h-11 items-center gap-3 py-1.5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{c.titulo}</span>
                        <span className="block text-[13px] text-texto-tenue">{c.momento}</span>
                      </span>
                      {c.tono && misa.mostrarAcordes && (
                        <b className="shrink-0 font-cifrado font-bold text-acento">{nombrar(c.tono)}</b>
                      )}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            )}
          </div>

          {misa.cantos.map((c, i) => (
            <section
              key={c.filaId}
              id={`canto-${c.filaId}`}
              aria-labelledby={`titulo-${c.filaId}`}
              className="mt-10 scroll-mt-14 px-4"
            >
              <p className="text-xs text-texto-tenue">
                {[`${i + 1} de ${misa.cantos.length}`, c.momento, c.tono && misa.mostrarAcordes ? `Tono ${nombrar(c.tono)}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <h2 id={`titulo-${c.filaId}`} className="titulo-libro mt-0.5 text-[1.5rem] leading-tight">
                {c.titulo}
              </h2>
              {c.autor && <p className="mt-1 text-sm text-texto-tenue">{c.autor}</p>}
              <div className="mt-4">
                <Cifrado
                  cifrado={c.cifrado}
                  tamano={misa.tamanoLetra}
                  mostrarAcordes={misa.mostrarAcordes}
                  herramientas={{
                    latina: misa.latina,
                    quienCanta: false,
                    resaltarMiCuerda: false,
                    miCuerda: null,
                    marcar: null,
                  }}
                  tocables={false}
                />
              </div>
            </section>
          ))}
        </>
      )}
    </main>
  )
}
