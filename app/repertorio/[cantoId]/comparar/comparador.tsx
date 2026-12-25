'use client'

import { useDeferredValue, useId, useMemo, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { compararVersiones, type Fila, type Verso } from '@/lib/motores/comparar-versiones'
import { Button } from '@/components/ui/button'
import { Toggle } from '@/components/ui/toggle'
import { IconoAcordes, IconoAgregar, IconoEditar, IconoQuitar } from '@/app/componentes/iconos'

/**
 * La isla de «Comparar con otra versión»: pegar y mirar.
 *
 * El texto pegado vive en el estado de este componente y en ningún otro lado:
 * ni base, ni `localStorage`, ni la URL. Al salir de la pantalla se pierde, que
 * es lo que pide el diseño (§18-1). La comparación la hace el motor puro acá
 * mismo, sin ir al servidor.
 *
 * Cada diferencia se marca con color Y con ícono y texto (WCAG 1.4.1): el ámbar
 * para los acordes —es el color de los acordes en toda la app—, el éxito para lo
 * que la otra trae de más, el peligro para lo que le falta y el marfil para la
 * letra cambiada.
 */
export default function Comparador({ cifrado, tonalidad }: { cifrado: string; tonalidad: string | null }) {
  const [texto, setTexto] = useState('')
  const [soloDiferencias, setSoloDiferencias] = useState(false)
  const campoId = useId()
  const ayudaId = useId()
  // Pegar un canto largo no traba el campo: la comparación sigue un paso atrás.
  const diferido = useDeferredValue(texto)

  const comparacion = useMemo(
    () => (diferido.trim() === '' ? null : compararVersiones({ nuestra: cifrado, otra: diferido, tonoNuestra: tonalidad })),
    [cifrado, diferido, tonalidad]
  )

  const filas = comparacion
    ? soloDiferencias
      ? comparacion.filas.filter((f) => f.tipo !== 'igual')
      : comparacion.filas
    : []
  const sinNadaEnComun = !!comparacion && comparacion.filas.every((f) => f.nuestra === null || f.otra === null)
  const tono = comparacion?.tonoNuestra ?? null

  return (
    <div className="mt-6 flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <div className="flex items-end justify-between gap-3">
          <label htmlFor={campoId} className="text-[15px] font-bold">
            Pega la otra versión
          </label>
          {texto !== '' && (
            <Button variant="ghost" size="lg" onClick={() => setTexto('')}>
              Borrar el texto
            </Button>
          )}
        </div>
        <textarea
          id={campoId}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={8}
          wrap="off"
          spellCheck={false}
          autoComplete="off"
          aria-describedby={ayudaId}
          placeholder={'G         D\nAsí, con los acordes sobre la letra…'}
          className="w-full resize-y rounded-xl border border-borde-fuerte bg-fondo p-3 font-cifrado text-[15px] leading-[1.45] text-texto placeholder:text-texto-tenue focus:outline-2 focus:outline-offset-1 focus:outline-acento"
        />
        <p id={ayudaId} className="max-w-prose text-sm text-texto-tenue">
          Acordes sobre la letra, ChordPro o Do-Re-Mi. La comparamos en el tono de la nuestra. No se guarda: al salir
          de esta pantalla, el texto se borra.
        </p>
      </section>

      {comparacion && !comparacion.vacia && (
        <section aria-labelledby={`${campoId}-resumen`} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1 border-y border-borde py-4" role="status" aria-live="polite">
            <h2 id={`${campoId}-resumen`} className="text-lg font-bold text-texto">
              {comparacion.resumen}
            </h2>
            <p className="text-sm text-texto-tenue">{textoDelTono(comparacion)}</p>
            {sinNadaEnComun && (
              <p className="text-sm text-peligro">No encontramos versos en común. ¿Es el mismo canto?</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Leyenda />
            <Toggle
              variant="outline"
              size="lg"
              pressed={soloDiferencias}
              onPressedChange={setSoloDiferencias}
              className="px-3"
            >
              Solo diferencias
            </Toggle>
          </div>

          {/* Encabezado de columnas: solo cuando van lado a lado. */}
          <div className="hidden grid-cols-2 gap-6 border-b border-borde pb-2 text-xs font-bold tracking-[0.12em] text-texto-tenue uppercase md:grid">
            <span>Nuestra{tono ? ` · ${tono}` : ''}</span>
            <span>La otra{tono && !comparacion.otraSinAcordes ? ` · llevada a ${tono}` : ''}</span>
          </div>

          {filas.length === 0 ? (
            <p className="text-texto-tenue">Sin diferencias que mostrar.</p>
          ) : (
            <ol className="flex flex-col">
              {filas.map((fila, k) => {
                // Una estrofa entera de más (o de menos) se marca una vez, en su
                // primer verso, y sigue con el mismo borde.
                const continua =
                  k > 0 &&
                  (fila.tipo === 'solo_otra' || fila.tipo === 'solo_nuestra') &&
                  filas[k - 1]!.tipo === fila.tipo &&
                  !fila.nuevaEstrofa
                return (
                  <FilaComparada
                    key={k}
                    fila={fila}
                    continua={continua}
                    separar={k > 0 && !continua && (soloDiferencias || fila.nuevaEstrofa)}
                  />
                )
              })}
            </ol>
          )}
        </section>
      )}
    </div>
  )
}

function textoDelTono(c: NonNullable<ReturnType<typeof compararVersiones>>): string {
  if (c.otraSinAcordes) return 'Comparamos solo la letra.'
  if (!c.tonoNuestra || !c.tonoOtra) return 'No pudimos saber el tono de una de las dos.'
  if (c.semitonos === 0) return `Las dos están en ${c.tonoNuestra}.`
  return `La otra está en ${c.tonoOtra}; para comparar la llevamos a ${c.tonoNuestra}, el tono de la nuestra.`
}

const MARCAS = {
  acordes: { icono: IconoAcordes, texto: 'Acordes distintos', color: 'text-acorde', borde: 'border-acorde' },
  letra: { icono: IconoEditar, texto: 'Letra distinta', color: 'text-texto', borde: 'border-texto' },
  solo_otra: { icono: IconoAgregar, texto: 'Solo en la otra', color: 'text-exito', borde: 'border-exito' },
  solo_nuestra: { icono: IconoQuitar, texto: 'Solo en la nuestra', color: 'text-peligro', borde: 'border-peligro' },
} as const

function Leyenda() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-texto-tenue" aria-label="Qué significa cada marca">
      {Object.entries(MARCAS).map(([clave, m]) => (
        <li key={clave} className={cn('flex items-center gap-1', m.color)}>
          <m.icono tamano={14} />
          {m.texto}
        </li>
      ))}
    </ul>
  )
}

function Marca({ fila }: { fila: Fila }) {
  const marcas: ReactNode[] = []
  const una = (clave: keyof typeof MARCAS, detalle?: string) => {
    const m = MARCAS[clave]
    marcas.push(
      <span key={clave} className={cn('flex items-center gap-1 text-xs font-bold', m.color)}>
        <m.icono tamano={14} />
        {m.texto}
        {detalle}
      </span>
    )
  }
  if (fila.tipo === 'solo_otra' || fila.tipo === 'solo_nuestra') una(fila.tipo)
  if (fila.letraDistinta) una('letra')
  if (fila.acordesDistintos > 0) una('acordes', ` (${fila.acordesDistintos})`)
  if (marcas.length === 0) return null
  return <div className="flex flex-wrap gap-x-3 gap-y-1 md:col-span-2">{marcas}</div>
}

function FilaComparada({ fila, separar, continua }: { fila: Fila; separar: boolean; continua: boolean }) {
  const igual = fila.tipo === 'igual'
  const solo = fila.tipo === 'solo_otra' || fila.tipo === 'solo_nuestra'
  const borde =
    fila.tipo === 'solo_otra' || fila.tipo === 'solo_nuestra'
      ? MARCAS[fila.tipo].borde
      : fila.letraDistinta
        ? MARCAS.letra.borde
        : fila.acordesDistintos > 0
          ? MARCAS.acordes.borde
          : 'border-transparent'

  return (
    <li
      className={cn(
        'grid grid-cols-1 gap-x-6 gap-y-1 border-l-[3px] py-1.5 pl-3 md:grid-cols-2',
        borde,
        separar && 'mt-4'
      )}
    >
      {!continua && <Marca fila={fila} />}
      {/* A 360 px, el lado que falta no se dibuja: la marca ya lo dice. Lado a
          lado, sí, para que las columnas sigan alineadas. */}
      <div className={cn(fila.nuestra === null && 'hidden md:block')}>
        <Lado verso={fila.nuestra} nombre="Nuestra" falta="La nuestra no lo tiene" mostrarNombre={!igual && !solo} />
      </div>
      {/* Igual en las dos: a 360 px se lee una sola vez; lado a lado, las dos. */}
      <div className={cn((igual || fila.otra === null) && 'hidden md:block')}>
        <Lado verso={fila.otra} nombre="La otra" falta="La otra no lo tiene" mostrarNombre={!igual && !solo} />
      </div>
    </li>
  )
}

function Lado({
  verso,
  nombre,
  falta,
  mostrarNombre,
}: {
  verso: Verso | null
  nombre: string
  falta: string
  mostrarNombre: boolean
}) {
  return (
    <div className="flex min-w-0 flex-col">
      {mostrarNombre && <span className="text-[11px] font-bold text-texto-tenue uppercase md:hidden">{nombre}</span>}
      {verso ? <VersoCifrado verso={verso} /> : <span className="py-1 text-sm text-texto-tenue italic">{falta}</span>}
    </div>
  )
}

/** Un verso con los acordes encima de la sílaba, en columnas que se pueden partir. */
function VersoCifrado({ verso }: { verso: Verso }) {
  const conAcordes = verso.acordes.length > 0
  return (
    <p className="flex min-w-0 flex-wrap items-end font-cifrado text-[15px] leading-snug">
      {verso.partes.map((p, i) => (
        <span key={i} className="inline-flex min-w-0 flex-col">
          {conAcordes && (
            <span
              className={cn(
                'self-start pr-1 font-bold whitespace-pre',
                p.distinto ? 'mr-1 rounded-sm bg-acorde px-0.5 text-fondo' : 'text-acorde'
              )}
            >
              {p.acorde ?? ' '}
              {p.distinto && <span className="sr-only"> (distinto)</span>}
            </span>
          )}
          <span className="break-words whitespace-pre-wrap text-texto">{p.texto || ' '}</span>
        </span>
      ))}
    </p>
  )
}
