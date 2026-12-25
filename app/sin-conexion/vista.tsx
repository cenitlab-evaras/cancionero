'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { CLAVE_SIN_CONEXION } from '@/lib/motores/sin-conexion'
import { misasGuardadas } from '@/lib/sin-conexion-almacen'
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
  const guardadas = useMemo(() => (crudo === undefined ? null : misasGuardadas(crudo)), [crudo])
  const [elegida, setElegida] = useState<string | null>(null)

  if (guardadas === null) return null

  const misa = guardadas.find((m) => m.misaId === elegida) ?? guardadas[0]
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
            Este teléfono no tiene ninguna celebración guardada. La próxima vez, abre la celebración del domingo
            con señal: queda lista para leerla sin conexión.
          </p>
        </div>
      ) : (
        <>
          <div className="px-4 pt-4">
            {guardadas.length > 1 && (
              <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Celebraciones guardadas">
                {guardadas.map((m) => (
                  <button
                    key={m.misaId}
                    type="button"
                    aria-pressed={m.misaId === misa.misaId}
                    onClick={() => setElegida(m.misaId)}
                    className={clasesBotonIcono(
                      m.misaId === misa.misaId ? 'activo' : 'borde',
                      'px-3 text-sm'
                    )}
                  >
                    {fechaLarga(m.fecha)}
                  </button>
                ))}
              </div>
            )}
            <h1 className="titulo-pantalla leading-tight text-balance">{misa.nombre}</h1>
            <p className="mt-1 text-base text-texto-tenue">
              {[fechaLarga(misa.fecha), misa.lugar].filter(Boolean).join(' · ')}
            </p>
            <p className="mt-1 text-sm text-texto-tenue">
              Guardada {cuando(misa.guardadaEn)}. Si el director cambió algo
              después, lo verás al volver la señal.
            </p>

            <nav aria-label="Cantos de la celebración" className="mt-4">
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
