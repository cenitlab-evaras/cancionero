'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { guardarAjustesIA } from './acciones'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'
import type { AjustesIA } from '@/lib/datos/gasto-ia'

const campo =
  'tactil w-full min-w-0 rounded-[14px] border border-borde-fuerte bg-superficie px-3.5 text-base text-texto tabular-nums placeholder:text-texto-tenue focus:border-acento disabled:opacity-40'

/** «1,5» con coma, sin ceros de más; vacío si no hay tope. */
function aTexto(n: number | null): string {
  if (n === null) return ''
  return String(Number(n.toFixed(4))).replace('.', ',')
}

/**
 * El bloque «Topes» del panel: el interruptor de la IA y los ajustes, con un
 * solo «Guardar». El servidor valida con zod y la RLS decide.
 */
export default function FormularioTopes({ ajustes }: { ajustes: AjustesIA }) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const [iaActiva, setIaActiva] = useState(ajustes.iaActiva)
  const [topeSemanal, setTopeSemanal] = useState(aTexto(ajustes.topeSemanalUsd))
  const [topeMensual, setTopeMensual] = useState(aTexto(ajustes.topeMensualUsd))
  const [topeDiario, setTopeDiario] = useState(aTexto(ajustes.topeDiarioUsd))
  const [consultas, setConsultas] = useState(String(ajustes.consultasPorPersonaDia))
  const [aviso, setAviso] = useState(String(ajustes.avisoPorcentaje))
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState(false)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        setHecho(false)
        empezar(async () => {
          const r = await guardarAjustesIA({
            iaActiva,
            topeSemanal,
            topeMensual,
            topeDiario,
            consultasPorPersona: consultas,
            avisoPorcentaje: aviso,
          })
          if (!r.ok) {
            setError(r.error)
            return
          }
          setHecho(true)
          router.refresh()
        })
      }}
      className="mt-3 flex flex-col gap-4"
    >
      <button
        type="button"
        role="switch"
        aria-checked={iaActiva}
        onClick={() => {
          setIaActiva(!iaActiva)
          setHecho(false)
        }}
        disabled={ocupado}
        className={`tactil flex min-h-14 w-full items-center justify-between gap-3 rounded-[14px] border border-borde-fuerte px-4 text-left disabled:opacity-40 ${
          iaActiva ? 'bg-superficie-alta' : 'bg-superficie'
        }`}
      >
        <span className="min-w-0">
          <span className="block font-semibold">IA encendida</span>
          <span className="block text-sm text-texto-tenue">
            {iaActiva ? 'Los widgets pueden usar la IA.' : 'En pausa para todos, también para ti.'}
          </span>
        </span>
        <span
          aria-hidden
          className={`relative h-7 w-12 shrink-0 rounded-full border border-borde-fuerte transition-colors ${
            iaActiva ? 'bg-acento' : 'bg-superficie'
          }`}
        >
          <span
            className={`absolute top-0.5 size-[1.375rem] rounded-full shadow transition-transform motion-reduce:transition-none ${
              iaActiva ? 'translate-x-[1.375rem] bg-sobre-acento' : 'translate-x-0.5 bg-texto-tenue'
            }`}
          />
        </span>
      </button>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo id="tope-semanal" etiqueta="Tope semanal (US$)" ayuda="De lunes a domingo. Al llegar, la IA se detiene hasta el lunes.">
          <input
            id="tope-semanal"
            aria-describedby="tope-semanal-ayuda"
            inputMode="decimal"
            value={topeSemanal}
            onChange={(e) => setTopeSemanal(e.target.value)}
            disabled={ocupado}
            required
            autoComplete="off"
            className={campo}
          />
        </Campo>
        <Campo id="consultas" etiqueta="Consultas por persona al día" ayuda="Tú no tienes límite.">
          <input
            id="consultas"
            aria-describedby="consultas-ayuda"
            type="number"
            inputMode="numeric"
            min={0}
            max={500}
            step={1}
            value={consultas}
            onChange={(e) => setConsultas(e.target.value)}
            disabled={ocupado}
            required
            className={campo}
          />
        </Campo>
        <Campo id="tope-mensual" etiqueta="Tope mensual (US$)" ayuda="Opcional. Vacío = sin tope mensual.">
          <input
            id="tope-mensual"
            aria-describedby="tope-mensual-ayuda"
            inputMode="decimal"
            value={topeMensual}
            onChange={(e) => setTopeMensual(e.target.value)}
            disabled={ocupado}
            placeholder="Sin tope"
            autoComplete="off"
            className={campo}
          />
        </Campo>
        <Campo id="tope-diario" etiqueta="Tope diario (US$)" ayuda="Opcional. Vacío = sin tope diario.">
          <input
            id="tope-diario"
            aria-describedby="tope-diario-ayuda"
            inputMode="decimal"
            value={topeDiario}
            onChange={(e) => setTopeDiario(e.target.value)}
            disabled={ocupado}
            placeholder="Sin tope"
            autoComplete="off"
            className={campo}
          />
        </Campo>
        <Campo id="aviso" etiqueta="Avisarte al llegar al (%)" ayuda="Del tope semanal. Lo ves aquí y en Hoy.">
          <input
            id="aviso"
            aria-describedby="aviso-ayuda"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            step={1}
            value={aviso}
            onChange={(e) => setAviso(e.target.value)}
            disabled={ocupado}
            required
            className={campo}
          />
        </Campo>
      </div>

      <button type="submit" disabled={ocupado} className={clasesBotonIcono('lleno', 'w-full text-sm sm:w-auto sm:self-start sm:px-8')}>
        {ocupado ? 'Guardando…' : 'Guardar'}
      </button>
      <div aria-live="polite">
        {error && (
          <p role="alert" className="text-sm text-peligro">
            {error}
          </p>
        )}
        {hecho && <p className="text-sm text-exito">Listo, los topes quedaron guardados.</p>}
      </div>
    </form>
  )
}

function Campo({
  id,
  etiqueta,
  ayuda,
  children,
}: {
  id: string
  etiqueta: string
  ayuda: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-texto">
        {etiqueta}
      </label>
      {children}
      <p id={`${id}-ayuda`} className="text-[13px] leading-snug text-texto-tenue">
        {ayuda}
      </p>
    </div>
  )
}
