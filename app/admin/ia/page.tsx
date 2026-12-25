import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { ajustesIA, consumoEntre, nombresDe } from '@/lib/datos/gasto-ia'
import { hoyISO } from '@/lib/datos/historial'
import { leerSaldo } from '@/lib/ia/deepseek'
import { moverDia } from '@/lib/motores/fecha'
import { formatearUsd } from '@/lib/motores/costo-ia'
import {
  agrupar,
  diasDeSaldo,
  enPeriodo,
  estadoDelTope,
  nombreDelPeriodo,
  periodo,
  porPersona,
  resumen,
  ritmoDeLaSemana,
  ritmoDelMes,
  topePorCubeta,
  totales,
  type Periodo,
  type TipoPeriodo,
} from '@/lib/motores/gasto-ia'
import Cabecera from '@/app/componentes/cabecera'
import TituloSeccion from '@/app/componentes/titulo-seccion'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoAlerta, IconoVolver } from '@/app/componentes/iconos'
import { SinAcceso } from '@/app/admin/solicitudes/piezas'
import { tituloDe } from '@/lib/marca'
import Grafico from './grafico'
import FormularioTopes from './formulario-topes'

export const metadata = { title: tituloDe('Gasto de IA') }

/**
 * Panel del gasto de IA — docs/superpowers/specs/2026-12-25-gasto-ia-design.md §3.
 *
 * Solo el admin (`administrar_ia`; la RLS de `ia_consumo` e `ia_ajustes` lo
 * hace cumplir). Arriba Hoy · Esta semana · Este mes · Saldo en DeepSeek; el
 * selector de período elige la ventana del gráfico, los números y la tabla por
 * persona; abajo, los topes. Todo se calcula al leer.
 */

const TIPOS: { tipo: TipoPeriodo; texto: string }[] = [
  { tipo: 'dia', texto: 'Día' },
  { tipo: 'semana', texto: 'Semana' },
  { tipo: 'mes', texto: 'Mes' },
  { tipo: 'año', texto: 'Año' },
  { tipo: 'rango', texto: 'Rango' },
]

function uno(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v
}

export default async function GastoIAPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string | string[]; desde?: string | string[]; hasta?: string | string[] }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')
  if (!puede(sesion.sujeto, 'administrar_ia')) {
    return <SinAcceso sesion={sesion} texto="El gasto de la IA y sus topes los ve un administrador." />
  }

  const sp = await searchParams
  const pedido = uno(sp.p)
  const tipo: TipoPeriodo = TIPOS.some((t) => t.tipo === pedido) ? (pedido as TipoPeriodo) : 'semana'
  const hoy = hoyISO()
  const elegido = periodo(tipo, hoy, { desde: uno(sp.desde), hasta: uno(sp.hasta) })

  // Una sola lectura cubre el período elegido y las tarjetas (semana y mes).
  const desdeTarjetas = [moverDia(hoy, -7), `${hoy.slice(0, 7)}-01`].sort()[0]
  const desde = elegido.desde < desdeTarjetas ? elegido.desde : desdeTarjetas
  const hasta = elegido.hasta > hoy ? elegido.hasta : hoy

  const [ajustes, filas, saldo] = await Promise.all([ajustesIA(), consumoEntre(desde, hasta), leerSaldo()])
  if (!ajustes) {
    return <SinAcceso sesion={sesion} texto="No pude leer los ajustes de la IA. Revisa que la migración esté aplicada." />
  }

  const t = totales(filas, hoy)
  const pedidosHoy = enPeriodo(filas, periodo('dia', hoy)).length
  const semana = ritmoDeLaSemana(t.semana, hoy)
  const mes = ritmoDelMes(t.mes, hoy)
  const estado = estadoDelTope(t.semana, ajustes.topeSemanalUsd, ajustes.avisoPorcentaje)
  const alcanza = diasDeSaldo(saldo, mes.diario)

  const delPeriodo = enPeriodo(filas, elegido)
  const barras = agrupar(filas, elegido)
  const r = resumen(delPeriodo)
  const personas = porPersona(delPeriodo)
  const nombres = await nombresDe(personas.map((p) => p.perfilId).filter((x): x is string => x !== null))
  const tope = topePorCubeta(elegido.escala, ajustes)

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-4xl flex-1 px-5 pt-2 pb-10">
        <div className="-ml-3 pt-2">
          <EnlaceIcono href="/admin/perfiles" etiqueta="Volver a Cuentas y coros">
            <IconoVolver />
          </EnlaceIcono>
        </div>

        <h1 className="titulo-pantalla mt-1 leading-tight">Gasto de IA</h1>
        <p className="mt-2 max-w-prose text-sm text-texto-tenue">
          Lo que cobra DeepSeek por los widgets de Hoy, y los topes que lo frenan.
        </p>

        <Avisos iaActiva={ajustes.iaActiva} nivel={estado.nivel} porcentaje={estado.porcentaje} />

        <section aria-label="Resumen" className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Tarjeta titulo="Hoy" monto={formatearUsd(t.hoy)} detalle={pedidosHoy === 1 ? '1 pedido' : `${pedidosHoy} pedidos`} />
          <Tarjeta
            titulo="Esta semana"
            monto={formatearUsd(t.semana)}
            detalle={`de ${formatearUsd(ajustes.topeSemanalUsd)} · ${estado.porcentaje} %`}
            progreso={{ porcentaje: estado.porcentaje, nivel: estado.nivel }}
          />
          <Tarjeta
            titulo="Este mes"
            monto={formatearUsd(t.mes)}
            detalle={
              ajustes.topeMensualUsd !== null ? `de ${formatearUsd(ajustes.topeMensualUsd)}` : 'sin tope mensual'
            }
          />
          <Tarjeta
            titulo="Saldo en DeepSeek"
            monto={saldo === null ? null : formatearUsd(saldo)}
            detalle={saldo === null ? 'No pude leer el saldo' : 'en vivo'}
          />
        </section>

        <section aria-labelledby="titulo-periodo" className="mt-8">
          <TituloSeccion id="titulo-periodo">Período</TituloSeccion>
          <Selector actual={elegido} />
          {elegido.tipo === 'rango' && <FormularioRango periodo={elegido} />}

          <Grafico barras={barras} tope={tope} titulo={nombreDelPeriodo(elegido)} />

          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <Dato termino="Pedidos" valor={String(r.pedidos)} />
            <Dato termino="Costo medio" valor={r.costoMedioUsd === null ? '—' : formatearUsd(r.costoMedioUsd)} />
            <Dato termino="Gasto del período" valor={formatearUsd(r.costoUsd)} />
            <Dato termino="Proyección a fin de semana" valor={formatearUsd(semana.proyeccionFinDeSemana)} />
            <Dato termino="Proyección a fin de mes" valor={formatearUsd(mes.proyeccionFinDeMes)} />
            <Dato
              termino="El saldo alcanza para"
              valor={
                saldo === null ? 'No se sabe' : alcanza === null ? 'Sin gasto este mes' : alcanza === 1 ? '~1 día' : `~${alcanza} días`
              }
            />
          </dl>
          <p className="mt-2 text-[13px] text-texto-tenue">
            Las proyecciones y los días de saldo van al ritmo de lo gastado esta semana y este mes.
          </p>
        </section>

        <section aria-labelledby="titulo-personas" className="mt-8">
          <TituloSeccion id="titulo-personas" detalle={personas.length || undefined} detalleHablado={`${personas.length} personas`}>
            Por persona
          </TituloSeccion>
          {personas.length === 0 ? (
            <p className="mt-2 text-sm text-texto-tenue">Nadie usó la IA en este período.</p>
          ) : (
            <table className="mt-2 w-full text-left text-sm tabular-nums">
              <thead className="text-texto-tenue">
                <tr>
                  <th className="py-2 font-normal">Persona</th>
                  <th className="py-2 text-right font-normal">Pedidos</th>
                  <th className="py-2 text-right font-normal">Gasto</th>
                </tr>
              </thead>
              <tbody>
                {personas.map((p) => (
                  <tr key={p.perfilId ?? 'sin'} className="border-t border-borde">
                    <td className="max-w-0 truncate py-2 pr-2">
                      {p.perfilId ? (
                        <span data-privado>{nombres.get(p.perfilId) ?? 'Sin nombre'}</span>
                      ) : (
                        <span className="text-texto-tenue">Cuenta borrada</span>
                      )}
                    </td>
                    <td className="py-2 text-right">{p.pedidos}</td>
                    <td className="py-2 text-right">{formatearUsd(p.costoUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section aria-labelledby="titulo-topes" className="mt-8 max-w-2xl">
          <TituloSeccion id="titulo-topes">Topes</TituloSeccion>
          <p className="mt-1 text-sm text-texto-tenue">
            Al llegar a un tope, los widgets dejan de usar la IA y le dicen a cada uno cuándo vuelve. Lo
            que no usa IA sigue funcionando. Tus pedidos suman, pero no te frenan.
          </p>
          <FormularioTopes ajustes={ajustes} />
        </section>
      </main>
    </>
  )
}

function Avisos({ iaActiva, nivel, porcentaje }: { iaActiva: boolean; nivel: string; porcentaje: number }) {
  const mensajes: string[] = []
  if (!iaActiva) mensajes.push('La IA está en pausa: nadie puede armar widgets con IA.')
  if (nivel === 'alcanzado') mensajes.push(`Se llegó al tope de esta semana (${porcentaje} %). La IA vuelve el lunes para el coro.`)
  else if (nivel === 'aviso') mensajes.push(`Ya va el ${porcentaje} % del tope de esta semana.`)
  if (mensajes.length === 0) return null
  return (
    <div role="status" className="mt-4 flex items-start gap-3 rounded-[14px] border border-peligro/60 bg-superficie px-4 py-3">
      <IconoAlerta tamano={20} className="mt-0.5 shrink-0 text-peligro" />
      <div className="min-w-0 text-sm">
        {mensajes.map((m) => (
          <p key={m}>{m}</p>
        ))}
      </div>
    </div>
  )
}

function Tarjeta({
  titulo,
  monto,
  detalle,
  progreso,
}: {
  titulo: string
  monto: string | null
  detalle: string
  progreso?: { porcentaje: number; nivel: string }
}) {
  return (
    <div className="min-w-0 rounded-[18px] border border-borde bg-superficie p-3.5">
      <p className="text-[13px] font-semibold text-texto-tenue">{titulo}</p>
      {monto === null ? (
        <p className="mt-1 text-[15px] leading-tight font-semibold text-texto">{detalle}</p>
      ) : (
        <>
          <p className="mt-1 truncate text-[22px] leading-tight font-extrabold tracking-[-0.01em] tabular-nums">{monto}</p>
          <p className="mt-0.5 truncate text-[13px] text-texto-tenue tabular-nums">{detalle}</p>
        </>
      )}
      {progreso && (
        <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-superficie-alta">
          <div
            className={`h-full rounded-full ${progreso.nivel === 'normal' ? 'bg-acento' : 'bg-peligro'}`}
            style={{ width: `${Math.min(100, progreso.porcentaje)}%` }}
          />
        </div>
      )}
    </div>
  )
}

function Dato({ termino, valor }: { termino: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-texto-tenue">{termino}</dt>
      <dd className="truncate font-semibold tabular-nums">{valor}</dd>
    </div>
  )
}

function Selector({ actual }: { actual: Periodo }) {
  const base =
    'tactil inline-flex min-h-11 min-w-0 items-center justify-center rounded-full px-1 text-[12.5px] font-bold transition-colors'
  return (
    <nav aria-label="Período" className="mt-3 grid grid-cols-5 gap-1 rounded-full border border-borde-fuerte bg-superficie p-1 sm:max-w-md">
      {TIPOS.map(({ tipo, texto }) => {
        const activo = actual.tipo === tipo
        const href =
          tipo === 'rango'
            ? `/admin/ia?p=rango&desde=${actual.desde}&hasta=${actual.hasta}`
            : `/admin/ia?p=${encodeURIComponent(tipo)}`
        return (
          <Link
            key={tipo}
            href={href}
            aria-current={activo ? 'page' : undefined}
            className={`${base} ${activo ? 'bg-acento text-sobre-acento' : 'text-texto-tenue hover:text-texto'}`}
          >
            {texto}
          </Link>
        )
      })}
    </nav>
  )
}

/** El rango va por GET: dos fechas y «Ver», sin JavaScript. */
function FormularioRango({ periodo: p }: { periodo: Periodo }) {
  const campo =
    'tactil w-full min-w-0 rounded-[14px] border border-borde-fuerte bg-superficie px-3 text-base text-texto focus:border-acento'
  return (
    <form action="/admin/ia" className="mt-3 grid grid-cols-2 items-end gap-2 sm:max-w-md sm:grid-cols-[1fr_1fr_auto]">
      <input type="hidden" name="p" value="rango" />
      <label className="flex min-w-0 flex-col gap-1 text-sm text-texto-tenue">
        Desde
        <input type="date" name="desde" defaultValue={p.desde} required className={campo} />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-sm text-texto-tenue">
        Hasta
        <input type="date" name="hasta" defaultValue={p.hasta} required className={campo} />
      </label>
      <button
        type="submit"
        className="tactil col-span-2 inline-flex min-h-11 items-center justify-center rounded-[14px] border border-borde-fuerte px-5 text-sm font-bold text-texto hover:bg-superficie-alta sm:col-span-1"
      >
        Ver
      </button>
    </form>
  )
}
