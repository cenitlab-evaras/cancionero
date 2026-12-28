import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { cantosDisponibles, obtenerMisa } from '@/lib/datos/misas'
import Cabecera from '@/app/componentes/cabecera'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoVolver } from '@/app/componentes/iconos'
import Armador from './armador'
import { catalogosParaEditar } from '@/lib/datos/repertorio'
import { momentosDeMisa, ofrecerEnLibre, ofrecerEnMomentosPropios } from '@/lib/motores/celebraciones'
import { celebracionesDelCoro } from '@/lib/datos/celebraciones'
import { hoyISO } from '@/lib/datos/historial'
import { tituloDe } from '@/lib/marca'
import { diaLiturgico, resumenDelDia, type Color } from '@/lib/motores/tiempo-liturgico'
import { fechaLarga } from '@/lib/motores/fecha'
import { porQueCalza } from '@/lib/motores/sugerencia-liturgica'
import { lecturasDeMisa } from '@/lib/datos/lecturas'

/** El color del día como un punto: visible en los dos temas gracias al borde. */
const PUNTO: Record<Color, string> = {
  morado: '#7d4fc0',
  rosa: '#e48fb3',
  blanco: '#ffffff',
  rojo: '#d2402f',
  verde: '#3f9a52',
}

export const metadata = { title: tituloDe('Armar la celebración') }

export default async function EditarMisaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const { id } = await params
  const misa = await obtenerMisa(id)

  if (!misa) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
          <h1 className="titulo-pantalla leading-tight text-peligro">
            No tienes acceso a esta celebración
          </h1>
          <Link
            href="/misas"
            className="mt-6 inline-block text-sm text-acento underline underline-offset-2"
          >
            Volver a las celebraciones
          </Link>
        </main>
      </>
    )
  }

  // La pantalla no decide seguridad: consulta la matriz para no ofrecer lo que
  // la server action va a rechazar igual (PRD §8.3).
  if (!puede(sesion.sujeto, 'asignar_cantos_misa')) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
          <h1 className="titulo-pantalla leading-tight text-peligro">
            No tienes permiso para armar esta celebración
          </h1>
          <p className="mt-2 max-w-prose text-sm text-texto-tenue">
            Asignar los cantos de la celebración es trabajo del director del coro.
          </p>
          <Link
            href={`/misas/${id}`}
            className="mt-6 inline-block text-sm text-acento underline underline-offset-2"
          >
            Ver la celebración
          </Link>
        </main>
      </>
    )
  }

  // El mapa de segmentos en orden litúrgico: la pantalla muestra cómo se va
  // llenando cada uno y cuáles siguen vacíos (2026-11-18).
  // 2026-12-24 · Una misa de celebración suma sus momentos propios; una de
  // siempre no los ve (ni sus cantos en el armador).
  const [{ momentos: todos }, todosDisponibles, celebraciones, lecturas] = await Promise.all([
    catalogosParaEditar(),
    cantosDisponibles(
      misa.coroId,
      misa.cantos.map((c) => c.cantoId)
    ),
    misa.tipoCelebracion ? celebracionesDelCoro(misa.coroId) : Promise.resolve(null),
    misa.fecha ? lecturasDeMisa(misa.id) : Promise.resolve([]),
  ])
  const celebracion = celebraciones?.catalogo.find((c) => c.codigo === misa.tipoCelebracion)
  // 2026-12-25 · Una celebración libre (Ensayo) no tiene momentos fijos: un
  // solo momento y cualquier canto del repertorio.
  const libre = celebracion?.libre === true
  const momentos = momentosDeMisa(todos, misa.tipoCelebracion, libre)
  const permitidos = new Set(momentos.map((m) => m.id))
  const paraCelebracion =
    celebracion && !libre
      ? { nombre: celebracion.nombre, marcados: celebraciones!.marcas.filter((m) => m.celebracion === celebracion.codigo).map((m) => m.cantoId) }
      : null
  // Los momentos propios casi nunca están en la ficha de un canto: ahí se
  // ofrecen los marcados para la celebración.
  const disponibles = libre
    ? ofrecerEnLibre(todosDisponibles, momentos[0])
    : ofrecerEnMomentosPropios(
        todosDisponibles.filter((c) => permitidos.has(c.momentoId)),
        momentos.filter((m) => m.celebracion !== null),
        new Set(paraCelebracion?.marcados ?? [])
      )

  // Paso 4 (2026-12-28): el día litúrgico de la fecha de la misa, para armarla
  // durante la semana sabiendo qué se celebra. Un ensayo no lo necesita.
  const dia = misa.fecha && !libre ? diaLiturgico(misa.fecha) : null
  // Fase 3: por qué calza cada canto con ese día (la cita de las lecturas, la
  // ocasión o el tiempo). Lo decide el motor; el armador solo lo dibuja.
  const razones: Record<string, string> = {}
  if (dia) {
    for (const c of disponibles) {
      const razon = porQueCalza(c.liturgia, dia, lecturas)
      if (razon) razones[c.id] = razon
    }
  }

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-10">
        <div className="-ml-3 pt-2">
          <EnlaceIcono href={`/misas/${misa.id}`} etiqueta="Volver a la celebración">
            <IconoVolver />
          </EnlaceIcono>
        </div>
        <h1 className="titulo-pantalla mt-1 leading-tight text-balance">
          {misa.nombre}
        </h1>
        {dia && (
          <p className="mt-1 flex items-start gap-2 text-sm text-texto">
            <span
              aria-hidden
              className="mt-1.5 size-2.5 shrink-0 rounded-full border border-borde-fuerte"
              style={{ backgroundColor: PUNTO[dia.color] }}
            />
            <span>
              <span className="text-texto-tenue">{fechaLarga(misa.fecha!)} · </span>
              {resumenDelDia(dia)}
            </span>
          </p>
        )}
        <p className="mt-1 max-w-prose text-sm text-texto-tenue">
          {libre
            ? 'Elige los cantos que quieras ensayar, en el orden que quieras.'
            : 'Elige los cantos de cada momento.'}{' '}
          Si hace falta, fija el tono con el que se cantan en esta celebración.
        </p>

        <Armador
          misaId={misa.id}
          asignados={misa.cantos}
          disponibles={disponibles}
          hoy={hoyISO()}
          momentos={momentos.map((m) => ({ nombre: m.nombre, orden: m.orden }))}
          lugar={misa.lugar}
          paraCelebracion={paraCelebracion}
          razones={razones}
        />
      </main>
    </>
  )
}
