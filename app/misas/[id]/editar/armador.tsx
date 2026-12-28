'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  agregarCanto,
  cambiarTono,
  guardarContextoDeMisa,
  moverCanto,
  quitarCanto,
} from '../../acciones'
import { cambiarTonoDeMisa, tonalidadDeLaFila } from '@/lib/motores/tono-en-la-misa'
import type { CantoDeMisa } from '@/lib/datos/misas'

import { recomendar, type Candidato } from '@/lib/motores/recomendacion'
import { coincideBusqueda } from '@/lib/motores/busqueda'
import { avisoDelCambio, comoDeshacer, type CambioDelArmado } from '@/lib/motores/deshacer-armado'
import { describirAntiguedad } from '@/lib/motores/historial'
import type { CantoDisponible } from '@/lib/datos/misas'
import { BotonIcono, clasesBotonIcono } from '@/app/componentes/boton-icono'
import {
  IconoAgregar,
  IconoBajar,
  IconoBuscar,
  IconoCerrar,
  IconoListo,
  IconoQuitar,
  IconoSubir,
} from '@/app/componentes/iconos'

type Disponible = CantoDisponible

/** Mismo campo que el diálogo del contexto: la app tiene una sola forma. */
const CAMPO =
  'h-11 w-full rounded-lg border border-borde-fuerte bg-superficie px-3 text-base text-texto transition-colors placeholder:text-texto-tenue hover:border-texto-tenue focus:border-acento disabled:opacity-60'

/**
 * Armar la misa: agregar un canto por momento, moverlo y quitarlo.
 *
 * Ninguna decisión de orden vive acá — la toma el motor puro del lado del
 * servidor. Esto es solo el pegamento: llamar la acción y refrescar.
 */
export default function Armador({
  misaId,
  asignados,
  disponibles,
  hoy,
  momentos,
  lugar,
  paraCelebracion = null,
  razones = {},
}: {
  misaId: string
  asignados: CantoDeMisa[]
  disponibles: Disponible[]
  /** El día del coro, no el del servidor (§17.1-octies). */
  hoy: string
  /** El catálogo de momentos, en orden litúrgico: es el mapa del armado. */
  momentos: { nombre: string; orden: number }[]
  /** Texto libre; el otro camino es el lápiz del contexto. */
  lugar: string | null
  /**
   * 2026-12-24 · Misa de Matrimonio o Bautizo: en cada momento van primero
   * los cantos marcados para esa celebración.
   */
  paraCelebracion?: { nombre: string; marcados: string[] } | null
  /**
   * Paso 4 (2026-12-28) · por qué calza cada canto con el día litúrgico de la
   * misa: «Cuaresma», «Mariano», «Jn 4,5-42». Los que tienen razón van arriba
   * en su momento, con la razón a la vista.
   */
  razones?: Record<string, string>
}) {
  const marcados = new Set(paraCelebracion?.marcados ?? [])
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()
  // 2026-12-25 · El texto libre «Celebración» se quitó: el tipo ya lo dice.
  const [valorLugar, setValorLugar] = useState(lugar ?? '')
  // Piloto (P16 del grilling, 2026-12-22): buscar en vez de abrir segmentos, y
  // deshacer el último agregar o quitar sin tener que buscarlo de nuevo.
  const [termino, setTermino] = useState('')
  const [cambio, setCambio] = useState<CambioDelArmado | null>(null)

  /**
   * `hecho` es lo que se podrá deshacer si la acción sale bien; cualquier otro
   * cambio (mover, tono, contexto, el propio deshacer) lo olvida: «Deshacer»
   * siempre habla del último cambio, nunca de uno de más atrás.
   */
  function correr(
    accion: () => Promise<{ ok: boolean; error?: string }>,
    hecho: CambioDelArmado | null = null
  ) {
    setError(null)
    setCambio(null)
    empezar(async () => {
      const r = await accion()
      if (!r.ok) setError(r.error ?? 'No pudimos guardar el cambio.')
      else setCambio(hecho)
      router.refresh()
    })
  }

  const reversion = cambio ? comoDeshacer(cambio, asignados) : null

  function deshacer() {
    if (!reversion) return
    correr(() =>
      reversion.tipo === 'quitar'
        ? quitarCanto({ misaId, filaId: reversion.filaId })
        : agregarCanto({
            misaId,
            cantoId: reversion.cantoId,
            momentoId: reversion.momentoId,
            transposicion: reversion.transposicion,
          })
    )
  }

  const buscando = termino.trim() !== ''
  const encontrados = buscando
    ? disponibles.filter((c) => coincideBusqueda(c, termino))
    : []

  function guardarContexto(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    correr(() =>
      guardarContextoDeMisa({
        misaId,
        // Vacío es válido: la acción lo guarda como «sin indicar».
        lugar: valorLugar.trim(),
      })
    )
  }

  /** H27 · `null` quita el tono fijado: cada uno vuelve a ver el suyo. */
  function fijarTono(filaId: string, transposicion: number | null) {
    correr(() => cambiarTono({ misaId, filaId, transposicion }))
  }

  // La misa, POR SEGMENTO (2026-11-18): los cantos se agrupan por momento
  // litúrgico y el director ve cómo se llena cada uno; subir y bajar mueven
  // dentro del segmento (lo resuelve `moverCanto` en la base).
  const grupos = useMemo(() => {
    const lista: { clave: string; nombre: string; orden: number; filas: CantoDeMisa[] }[] = []
    for (const c of asignados) {
      const ultimo = lista.at(-1)
      if (ultimo && ultimo.orden === c.momentoOrden && ultimo.nombre === c.momentoNombre) {
        ultimo.filas.push(c)
      } else {
        lista.push({
          clave: `${c.momentoOrden}·${c.momentoNombre}`,
          nombre: c.momentoNombre,
          orden: c.momentoOrden,
          filas: [c],
        })
      }
    }
    // Asignados llega en el orden guardado; se agrupa respetando el momento.
    return lista.sort((a, b) => a.orden - b.orden)
  }, [asignados])

  // Los segmentos del catálogo que todavía no tienen canto: el mapa de lo que
  // falta, sin obligar a nada (María o Salmos no siempre van).
  const vacios = momentos
    .filter((m) => !asignados.some((c) => c.momentoNombre === m.nombre))
    .map((m) => m.nombre)

  // Agrupado por momento para que el director busque como piensa la misa.
  const porMomento = disponibles.reduce<Record<string, Disponible[]>>((acc, c) => {
    ;(acc[c.momentoNombre] ??= []).push(c)
    return acc
  }, {})

  /**
   * H18 · dentro de cada momento, primero lo que hace más tiempo que no se
   * canta, y los nunca cantados aparte. El orden lo decide el motor; acá solo
   * se dibuja lo que devolvió.
   *
   * Los dos grupos salen separados (rediseño 2026-10-17): «nunca se cantó»
   * repetido en setenta filas era ruido que tapaba el dato útil —hace cuánto
   * se cantó lo demás—. Ahora se dice una vez, como encabezado de su grupo.
   */
  function ordenados(cantos: Disponible[]) {
    const { hacenFalta, nuncaCantados } = recomendar(
      cantos.map((c): Candidato => ({
        cantoId: c.id,
        titulo: c.titulo,
        estado: c.estado,
        ultima: c.ultima,
      })),
      hoy
    )
    const deId = new Map(cantos.map((c) => [c.id, c]))
    return {
      cantados: hacenFalta.map((r) => ({
        canto: deId.get(r.cantoId)!,
        cuando: describirAntiguedad(r.diasDesdeUltima) as string | null,
      })),
      nunca: nuncaCantados.map((r) => ({ canto: deId.get(r.cantoId)!, cuando: null })),
    }
  }

  function filaDisponible({ canto: c, cuando }: { canto: Disponible; cuando: string | null }) {
    const razon = razones[c.id]
    return (
      <li key={`${c.id}-${c.momentoId}`}>
        <button
          type="button"
          onClick={() =>
            correr(() => agregarCanto({ misaId, cantoId: c.id, momentoId: c.momentoId }), {
              tipo: 'agregado',
              cantoId: c.id,
              titulo: c.titulo,
              momentoNombre: c.momentoNombre,
            })
          }
          disabled={pendiente}
          aria-label={`Agregar ${c.titulo} en ${c.momentoNombre}`}
          className="tactil -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-superficie disabled:opacity-40"
        >
          <span className="min-w-0 flex-1 truncate">
            {c.titulo}
            {/* Buscando, la lista ya no está agrupada: el momento va en la fila. */}
            {buscando && <span className="text-texto-tenue"> · {c.momentoNombre}</span>}
            {razon && <span className="block truncate text-xs text-texto-tenue">{razon}</span>}
          </span>
          {/* H18 · el dato que el director NO puede calcular de memoria, y
              la razón por la que el orden es el que es. */}
          {cuando && <span className="shrink-0 text-sm text-texto-tenue">{cuando}</span>}
          <IconoAgregar tamano={18} className="shrink-0 text-acento" />
        </button>
      </li>
    )
  }

  // Buscando se lista en el orden del repertorio, con el «hace cuánto» de H18.
  const cuandoDe = new Map(ordenados(encontrados).cantados.map((x) => [x.canto.id, x.cuando]))

  return (
    <div className={pendiente ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      {error && (
        <p role="status" className="mt-4 text-sm text-peligro">
          {error}
        </p>
      )}

      {/* El lugar, como texto libre al armar; el lápiz del contexto sigue
          siendo el atajo. Guarda con `guardarContextoDeMisa`. */}
      <form onSubmit={guardarContexto} className="mt-5 border-b border-borde pb-4">
        <div className="flex gap-2">
          <label className="min-w-0 flex-1">
            <span className="block text-[12px] font-bold text-texto-tenue">Lugar</span>
            <input
              value={valorLugar}
              onChange={(e) => setValorLugar(e.target.value)}
              maxLength={200}
              placeholder="Capilla"
              disabled={pendiente}
              className={`${CAMPO} mt-1`}
            />
          </label>
        </div>
        <div className="mt-2 flex justify-end">
          <button
            type="submit"
            disabled={pendiente}
            className={clasesBotonIcono('borde', 'px-4')}
          >
            Guardar lugar
          </button>
        </div>
      </form>

      <div className="mt-5 flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-bold text-texto">
          En la celebración · {asignados.length}
        </h2>
        <span className="font-cifrado text-[12px] text-texto-tenue">toca para ordenar</span>
      </div>

      {asignados.length === 0 ? (
        <p className="mt-2 text-sm text-texto-tenue">
          Todavía no hay cantos. Agrega uno de la lista de abajo.
        </p>
      ) : (
        grupos.map((g) => (
          <section key={g.clave} className="mt-4">
            {/* El segmento y cuánto tiene: así se ve cómo se llena la celebración. */}
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
                {g.nombre} · {g.filas.length}
              </h3>
              <a
                href="#agregar-del-repertorio"
                aria-label={`Agregar un canto en ${g.nombre}`}
                className="tactil inline-flex min-h-11 items-center px-1 text-[22px] leading-none font-extrabold text-acento"
              >
                +
              </a>
            </div>
            <ol className="mt-1">
              {/* Subir y bajar juntos, de 44 px y con borde; quitar aparte, sin
                  borde y separado por un hueco: antes eran tres glifos de 36 px
                  pegados y el ✕ rojo quedaba a un dedo del ↓. */}
              {g.filas.map((c, i) => (
                <li key={c.id} className="border-b border-borde py-2 last:border-b-0">
                  <div className="flex min-h-11 items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{c.titulo}</span>
                      <span className="mt-0.5 block text-[13px] text-texto-tenue">
                        Tono{' '}
                        <b className="font-cifrado font-bold text-acento">
                          {tonalidadDeLaFila(c.tonalidadOriginal, c.tonoDeMisa) ?? semitonos(c.tonoDeMisa)}
                        </b>
                        {' · '}
                        {c.tonoDeMisa === null ? 'sin fijar' : 'fijado'}
                      </span>
                    </span>

                    <BotonIcono
                      etiqueta={`Subir ${c.titulo}`}
                      apariencia="borde"
                      onClick={() =>
                        correr(() => moverCanto({ misaId, filaId: c.id, direccion: 'arriba' }))
                      }
                      disabled={i === 0 || pendiente}
                    >
                      <IconoSubir tamano={18} />
                    </BotonIcono>
                    <BotonIcono
                      etiqueta={`Bajar ${c.titulo}`}
                      apariencia="borde"
                      onClick={() =>
                        correr(() => moverCanto({ misaId, filaId: c.id, direccion: 'abajo' }))
                      }
                      disabled={i === g.filas.length - 1 || pendiente}
                    >
                      <IconoBajar tamano={18} />
                    </BotonIcono>
                    <BotonIcono
                      etiqueta={`Quitar ${c.titulo} de la celebración`}
                      onClick={() =>
                        correr(() => quitarCanto({ misaId, filaId: c.id }), {
                          tipo: 'quitado',
                          cantoId: c.cantoId,
                          momentoId: c.momentoId,
                          titulo: c.titulo,
                          momentoNombre: c.momentoNombre,
                          tonoDeMisa: c.tonoDeMisa,
                        })
                      }
                      disabled={pendiente}
                      // La única acción destructiva del producto tiene el único color
                      // de peligro (PRD §11.1). Quitar de una misa no borra el
                      // canto del repertorio.
                      className="ml-3 !text-peligro"
                    >
                      <IconoQuitar tamano={18} />
                    </BotonIcono>
                  </div>

                  {/* H27 · En qué tono va este canto en ESTA misa. Sin fijar, cada
                      uno lo ve en su tono personal; fijado, todos lo ven en este. */}
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="w-12 shrink-0 text-sm text-texto-tenue">Tono</span>
                    <BotonIcono
                      etiqueta={`Bajar el tono de ${c.titulo} en esta celebración`}
                      apariencia="borde"
                      disabled={pendiente}
                      onClick={() => fijarTono(c.id, cambiarTonoDeMisa(c.tonoDeMisa, -1))}
                    >
                      <IconoQuitar tamano={18} />
                    </BotonIcono>
                    <span className="min-w-12 text-center font-cifrado font-bold text-acorde">
                      {tonalidadDeLaFila(c.tonalidadOriginal, c.tonoDeMisa) ?? semitonos(c.tonoDeMisa)}
                    </span>
                    <BotonIcono
                      etiqueta={`Subir el tono de ${c.titulo} en esta celebración`}
                      apariencia="borde"
                      disabled={pendiente}
                      onClick={() => fijarTono(c.id, cambiarTonoDeMisa(c.tonoDeMisa, 1))}
                    >
                      <IconoAgregar tamano={18} />
                    </BotonIcono>
                    {c.tonoDeMisa === null ? (
                      <span className="text-sm text-texto-tenue">sin fijar</span>
                    ) : (
                      <button
                        type="button"
                        disabled={pendiente}
                        onClick={() => fijarTono(c.id, null)}
                        className="tactil px-2 text-sm text-texto-tenue underline underline-offset-2 hover:text-texto disabled:opacity-40"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))
      )}

      {asignados.length > 0 && vacios.length > 0 && (
        <p className="mt-4 text-sm text-texto-tenue">
          Sin cantos todavía: {vacios.join(', ')}.
        </p>
      )}

      <div id="agregar-del-repertorio" className="mt-10 scroll-mt-4">
        <h2 className="text-[13px] font-bold text-texto">Agregar del repertorio</h2>
        {/* Sin cantos marcados, los momentos propios no tienen qué ofrecer. */}
        {paraCelebracion && marcados.size === 0 && (
          <p className="mt-1 text-sm text-texto-tenue">
            Todavía no hay cantos marcados para {paraCelebracion.nombre.toLowerCase()}. Se marcan desde la
            lectura de cada canto, en Celebraciones.
          </p>
        )}
        {disponibles.length > 0 && (
          <label className="mt-2 caja-campo flex h-12 items-center gap-2.5 rounded-2xl border border-borde-fuerte bg-superficie px-3.5">
            <IconoBuscar tamano={18} className="shrink-0 text-texto-tenue" />
            {/* `text-base`: con menos de 16 px, Safari de iPhone agranda la página. */}
            <input
              type="search"
              value={termino}
              onChange={(e) => setTermino(e.target.value)}
              placeholder="Buscar por título, autor o número"
              aria-label="Buscar un canto para agregar, por título, autor o número"
              className="min-w-0 flex-1 bg-transparent text-base text-texto outline-none placeholder:text-texto-tenue"
            />
          </label>
        )}
      </div>

      {buscando ? (
        encontrados.length === 0 ? (
          <p className="mt-3 text-sm text-texto-tenue">
            Ningún canto disponible coincide con «{termino.trim()}».
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-borde border-t border-borde">
            {encontrados.map((canto) =>
              filaDisponible({ canto, cuando: cuandoDe.get(canto.id) ?? null })
            )}
          </ul>
        )
      ) : disponibles.length === 0 ? (
        <p className="mt-2 text-sm text-texto-tenue">
          Todos los cantos del repertorio ya están en esta celebración.
        </p>
      ) : (
        Object.entries(porMomento).map(([momento, cantos]) => {
          const deLaCelebracion = cantos.filter((c) => marcados.has(c.id))
          const delDia = cantos.filter((c) => !marcados.has(c.id) && razones[c.id])
          const { cantados, nunca } = ordenados(cantos.filter((c) => !marcados.has(c.id) && !razones[c.id]))
          const primeros = ordenados(deLaCelebracion)
          const paraHoy = ordenados(delDia)
          // Plegado por segmento (2026-11-18): con el cancionero entero cargado,
          // la lista abierta medía 25 000 px. El director abre el segmento que
          // está llenando y el resto no estorba.
          return (
            <details key={momento} className="mt-3 border-t border-borde">
              <summary className="tactil flex min-h-11 cursor-pointer items-center gap-2 py-2 text-sm font-semibold text-texto-tenue">
                {momento}
                <span className="font-normal">· {cantos.length}</span>
                {delDia.length > 0 && <span className="font-normal text-acento">· {delDia.length} para este día</span>}
              </summary>
              {/* Primero lo propio de la celebración (Matrimonio, Bautizo);
                  después lo que calza con el día litúrgico; después el resto. */}
              {paraCelebracion && deLaCelebracion.length > 0 && (
                <>
                  <p className="mt-1 text-sm font-semibold text-acento">Para {paraCelebracion.nombre.toLowerCase()}</p>
                  <ul className="mt-1 divide-y divide-borde border-t border-borde">
                    {[...primeros.cantados, ...primeros.nunca].map(filaDisponible)}
                  </ul>
                </>
              )}
              {delDia.length > 0 && (
                <>
                  <p className="mt-3 text-sm font-semibold text-acento">Para este día</p>
                  <ul className="mt-1 divide-y divide-borde border-t border-borde">
                    {[...paraHoy.cantados, ...paraHoy.nunca].map(filaDisponible)}
                  </ul>
                </>
              )}
              {((paraCelebracion && deLaCelebracion.length > 0) || delDia.length > 0) &&
                cantados.length + nunca.length > 0 && <p className="mt-3 text-sm text-texto-tenue">Los demás</p>}
              {cantados.length > 0 && (
                <ul className="mt-1 divide-y divide-borde border-t border-borde">
                  {cantados.map(filaDisponible)}
                </ul>
              )}
              {nunca.length > 0 && (
                <>
                  <p className="mt-3 text-sm text-texto-tenue">
                    {nunca.length === 1 ? 'Nunca se cantó' : `Nunca se cantaron (${nunca.length})`}
                  </p>
                  <ul className="mt-1 divide-y divide-borde border-t border-borde">
                    {nunca.map(filaDisponible)}
                  </ul>
                </>
              )}
            </details>
          )
        })
      )}

      {/* El aviso con «Deshacer», sobre la barra de abajo. La región vive
          siempre en la página: así el lector de pantalla lo anuncia. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--alto-barra-nav)+0.75rem)] z-(--z-modal) flex justify-center"
      >
        {cambio && (
          <div className="pointer-events-auto flex w-full max-w-md items-center gap-2.5 rounded-[14px] bg-texto py-0.5 pr-2 pl-3.5 text-[15px] leading-snug text-fondo shadow-lg">
            <IconoListo tamano={20} className="shrink-0" />
            <span className="min-w-0 flex-1 py-2.5">{avisoDelCambio(cambio)}</span>
            {reversion && (
              <button
                type="button"
                onClick={deshacer}
                disabled={pendiente}
                className="tactil flex shrink-0 items-center rounded-lg px-2 font-bold underline underline-offset-3 disabled:opacity-50"
              >
                Deshacer
              </button>
            )}
            <button
              type="button"
              onClick={() => setCambio(null)}
              aria-label="Cerrar el aviso"
              className="tactil grid size-11 shrink-0 place-items-center rounded-lg"
            >
              <IconoCerrar tamano={18} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Un canto sin tonalidad original declarada: el tono de la misa en semitonos. */
function semitonos(n: number | null): string {
  if (!n) return n === 0 ? 'original' : '—'
  return n > 0 ? `+${n}` : String(n)
}
