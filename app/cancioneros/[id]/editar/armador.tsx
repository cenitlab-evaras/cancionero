'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  agregarAlCancionero,
  borrarCancionero,
  fijarTonoEnCancionero,
  moverEnCancionero,
  ponerRotulo,
  quitarDelCancionero,
  renombrarCancionero,
} from '../../acciones'
import type { CantoParaAgregar, FilaDeCancionero } from '@/lib/datos/cancioneros'
import { ROTULO_MAX, TITULO_MAX } from '@/lib/motores/cancionero'
import { coincideBusqueda } from '@/lib/motores/busqueda'
import { cambiarTonoDeMisa, tonalidadDeLaFila } from '@/lib/motores/tono-en-la-misa'
import { BotonIcono, clasesBotonIcono } from '@/app/componentes/boton-icono'
import { IconoAgregar, IconoBajar, IconoBuscar, IconoQuitar, IconoSubir } from '@/app/componentes/iconos'

const CAMPO =
  'h-11 w-full min-w-0 rounded-lg border border-borde-fuerte bg-superficie px-3 text-base text-texto transition-colors placeholder:text-texto-tenue hover:border-texto-tenue focus:border-acento disabled:opacity-60'

/** Cuántos resultados se pintan buscando: el repertorio entero no cabe en un teléfono. */
const TOPE_RESULTADOS = 30

/**
 * Armar un cancionero: título, cantos en orden (subir/bajar/quitar), tono
 * fijado por fila, rótulo libre y buscar en el repertorio para agregar. Es solo
 * pegamento: cada cambio llama su acción y refresca.
 */
export default function ArmadorCancionero({
  cancioneroId,
  titulo,
  filas,
  disponibles,
}: {
  cancioneroId: string
  titulo: string
  filas: FilaDeCancionero[]
  disponibles: CantoParaAgregar[]
}) {
  const router = useRouter()
  const [pendiente, empezar] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [nuevoTitulo, setNuevoTitulo] = useState(titulo)
  const [termino, setTermino] = useState('')
  const [borrando, setBorrando] = useState(false)

  function correr(accion: () => Promise<{ ok: boolean; error?: string } | void>, exito?: string) {
    setError(null)
    setAviso(null)
    empezar(async () => {
      const r = await accion()
      if (r && !r.ok) setError(r.error ?? 'No pudimos guardar el cambio.')
      else if (exito) setAviso(exito)
      router.refresh()
    })
  }

  const yaEstan = new Set(filas.map((f) => f.cantoId))
  const buscando = termino.trim() !== ''
  const encontrados = buscando
    ? disponibles.filter((c) => !yaEstan.has(c.id) && coincideBusqueda(c, termino))
    : []

  return (
    <div className={pendiente ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          correr(() => renombrarCancionero({ id: cancioneroId, titulo: nuevoTitulo }), 'Título guardado.')
        }}
        className="mt-4"
      >
        <label htmlFor="titulo" className="block text-[12px] font-bold text-texto-tenue">
          Título
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="titulo"
            value={nuevoTitulo}
            onChange={(e) => setNuevoTitulo(e.target.value)}
            maxLength={TITULO_MAX}
            disabled={pendiente}
            className={CAMPO}
          />
          <button
            type="submit"
            disabled={pendiente || nuevoTitulo.trim() === '' || nuevoTitulo.trim() === titulo}
            className={clasesBotonIcono('borde', 'px-4 text-sm font-semibold')}
          >
            Guardar
          </button>
        </div>
      </form>

      <p role="status" className="mt-2 min-h-5 text-sm">
        {error ? <span className="text-peligro">{error}</span> : aviso ? <span className="text-texto-tenue">{aviso}</span> : null}
      </p>

      <h2 className="mt-3 text-[13px] font-bold text-texto">En el cancionero · {filas.length}</h2>
      {filas.length === 0 ? (
        <p className="mt-2 text-sm text-texto-tenue">Este cancionero todavía no tiene cantos. Búscalos abajo.</p>
      ) : (
        <ol className="mt-1">
          {filas.map((f, i) => (
            <li key={f.id} className="border-b border-borde py-2 last:border-b-0">
              <div className="flex min-h-11 items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{f.titulo}</span>
                  {f.archivado && <span className="block text-[12px] text-texto-tenue">archivado</span>}
                </span>
                <BotonIcono
                  etiqueta={`Subir ${f.titulo}`}
                  apariencia="borde"
                  disabled={i === 0 || pendiente}
                  onClick={() => correr(() => moverEnCancionero({ id: cancioneroId, filaId: f.id, delta: -1 }))}
                >
                  <IconoSubir tamano={18} />
                </BotonIcono>
                <BotonIcono
                  etiqueta={`Bajar ${f.titulo}`}
                  apariencia="borde"
                  disabled={i === filas.length - 1 || pendiente}
                  onClick={() => correr(() => moverEnCancionero({ id: cancioneroId, filaId: f.id, delta: 1 }))}
                >
                  <IconoBajar tamano={18} />
                </BotonIcono>
                <BotonIcono
                  etiqueta={`Quitar ${f.titulo} del cancionero`}
                  disabled={pendiente}
                  onClick={() => correr(() => quitarDelCancionero({ id: cancioneroId, filaId: f.id }), `Quitaste «${f.titulo}».`)}
                  className="ml-3 !text-peligro"
                >
                  <IconoQuitar tamano={18} />
                </BotonIcono>
              </div>

              <div className="mt-1.5 flex items-center gap-2">
                <span className="w-12 shrink-0 text-sm text-texto-tenue">Tono</span>
                <BotonIcono
                  etiqueta={`Bajar el tono de ${f.titulo}`}
                  apariencia="borde"
                  disabled={pendiente}
                  onClick={() =>
                    correr(() =>
                      fijarTonoEnCancionero({ id: cancioneroId, filaId: f.id, transposicion: cambiarTonoDeMisa(f.transposicion, -1) })
                    )
                  }
                >
                  <IconoQuitar tamano={18} />
                </BotonIcono>
                <span className="min-w-12 text-center font-cifrado font-bold text-acorde">
                  {tonalidadDeLaFila(f.tonalidadOriginal, f.transposicion) ?? semitonos(f.transposicion)}
                </span>
                <BotonIcono
                  etiqueta={`Subir el tono de ${f.titulo}`}
                  apariencia="borde"
                  disabled={pendiente}
                  onClick={() =>
                    correr(() =>
                      fijarTonoEnCancionero({ id: cancioneroId, filaId: f.id, transposicion: cambiarTonoDeMisa(f.transposicion, 1) })
                    )
                  }
                >
                  <IconoAgregar tamano={18} />
                </BotonIcono>
                {f.transposicion === null ? (
                  <span className="text-sm text-texto-tenue">sin fijar</span>
                ) : (
                  <button
                    type="button"
                    disabled={pendiente}
                    onClick={() => correr(() => fijarTonoEnCancionero({ id: cancioneroId, filaId: f.id, transposicion: null }))}
                    className="tactil px-2 text-sm text-texto-tenue underline underline-offset-2 hover:text-texto disabled:opacity-40"
                  >
                    Quitar
                  </button>
                )}
              </div>

              <Rotulo
                key={`${f.id}-${f.rotulo ?? ''}`}
                inicial={f.rotulo ?? ''}
                filaId={f.id}
                titulo={f.titulo}
                deshabilitado={pendiente}
                alGuardar={(rotulo) => correr(() => ponerRotulo({ id: cancioneroId, filaId: f.id, rotulo }), 'Rótulo guardado.')}
              />
            </li>
          ))}
        </ol>
      )}

      <div className="mt-8">
        <h2 className="text-[13px] font-bold text-texto">Agregar del repertorio</h2>
        <label className="mt-2 caja-campo flex h-12 items-center gap-2.5 rounded-2xl border border-borde-fuerte bg-superficie px-3.5">
          <IconoBuscar tamano={18} className="shrink-0 text-texto-tenue" />
          <input
            type="search"
            value={termino}
            onChange={(e) => setTermino(e.target.value)}
            placeholder="Buscar por título, autor o número"
            aria-label="Buscar un canto para agregar, por título, autor o número"
            className="min-w-0 flex-1 bg-transparent text-base text-texto outline-none placeholder:text-texto-tenue"
          />
        </label>
        {buscando &&
          (encontrados.length === 0 ? (
            <p className="mt-3 text-sm text-texto-tenue">Ningún canto disponible coincide con «{termino.trim()}».</p>
          ) : (
            <ul className="mt-3 divide-y divide-borde border-t border-borde">
              {encontrados.slice(0, TOPE_RESULTADOS).map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    disabled={pendiente}
                    onClick={() => correr(() => agregarAlCancionero({ id: cancioneroId, cantoId: c.id }), `Agregaste «${c.titulo}».`)}
                    aria-label={`Agregar ${c.titulo}`}
                    className="tactil -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-superficie disabled:opacity-40"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {c.titulo}
                      {c.autor && <span className="text-texto-tenue"> · {c.autor}</span>}
                    </span>
                    <IconoAgregar tamano={18} className="shrink-0 text-acento" />
                  </button>
                </li>
              ))}
              {encontrados.length > TOPE_RESULTADOS && (
                <li className="py-2 text-sm text-texto-tenue">Hay más: escribe un poco más para acotar.</li>
              )}
            </ul>
          ))}
      </div>

      <div className="mt-12 border-t border-borde pt-5">
        {borrando ? (
          <div>
            <p className="text-sm text-texto">¿Borrar «{titulo}»? Los cantos siguen en el repertorio.</p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={pendiente}
                onClick={() => correr(() => borrarCancionero({ id: cancioneroId }))}
                className="tactil inline-flex min-h-11 items-center rounded-xl bg-peligro px-4 text-sm font-bold text-fondo disabled:opacity-50"
              >
                Sí, borrar
              </button>
              <button type="button" onClick={() => setBorrando(false)} className={clasesBotonIcono('borde', 'px-4 text-sm')}>
                No
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setBorrando(true)}
            className="tactil inline-flex min-h-11 items-center rounded-xl px-1 text-sm font-semibold text-peligro"
          >
            Borrar el cancionero
          </button>
        )}
      </div>
    </div>
  )
}

/** El rótulo libre de la fila («Entrada», «Despedida»): se guarda con Enter o al salir del campo. */
function Rotulo({
  inicial,
  filaId,
  titulo,
  deshabilitado,
  alGuardar,
}: {
  inicial: string
  filaId: string
  titulo: string
  deshabilitado: boolean
  alGuardar: (rotulo: string) => void
}) {
  const [valor, setValor] = useState(inicial)
  const guardar = () => {
    if (valor.trim() !== inicial.trim()) alGuardar(valor)
  }
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <label htmlFor={`rotulo-${filaId}`} className="w-12 shrink-0 text-sm text-texto-tenue">
        Rótulo
      </label>
      <input
        id={`rotulo-${filaId}`}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        onBlur={guardar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            guardar()
          }
        }}
        maxLength={ROTULO_MAX}
        placeholder="Entrada, Despedida…"
        aria-label={`Rótulo de ${titulo}`}
        disabled={deshabilitado}
        className={CAMPO}
      />
    </div>
  )
}

/** Un canto sin tonalidad original declarada: el tono fijado en semitonos. */
function semitonos(n: number | null): string {
  if (!n) return n === 0 ? 'original' : '—'
  return n > 0 ? `+${n}` : String(n)
}
