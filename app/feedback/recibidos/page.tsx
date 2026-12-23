import Link from 'next/link'
import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { feedbackRecibidos, purgarCapturasRevisadas } from '@/lib/datos/feedback'
import { cuandoFue, momentoExacto } from '@/lib/motores/fecha'
import Cabecera from '@/app/componentes/cabecera'
import { SinAcceso } from '@/app/admin/solicitudes/piezas'
import Bandeja, { type Comentario, type Filtro } from './bandeja'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Comentarios recibidos') }

const ROL: Record<string, string> = { admin: 'Admin', usuario: 'Usuario', externo: 'Externo' }

type Params = { estado?: string | string[]; tipo?: string | string[]; id?: string | string[] }

/** Un parámetro de la URL, solo si es uno de los esperados. */
function uno<T extends string>(valor: string | string[] | undefined, validos: readonly T[]): T | null {
  return typeof valor === 'string' && (validos as readonly string[]).includes(valor) ? (valor as T) : null
}

/**
 * Comentarios recibidos — docs/superpowers/specs/2026-12-22-feedback-design.md
 * §Experiencia 6. La bandeja del admin: pestañas Nuevos / Revisados y filtros
 * en la URL (`?estado`, `?tipo`, `?id`), así recargar o volver atrás deja todo
 * donde estaba. En escritorio, lista y detalle lado a lado; en el teléfono,
 * lista → detalle. La isla `Bandeja` lleva la selección, los atajos y Deshacer.
 *
 * Nunca muestra correos ni teléfonos de nadie: nombre, rol y coro.
 */
export default async function RecibidosPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (sesion.sujeto.rol !== 'admin' || !sesion.sujeto.aprobado) {
    return <SinAcceso sesion={sesion} texto="Los comentarios los revisa un administrador." />
  }

  // Después del portón y antes de leer: la purga usa el cliente admin y no mira la sesión.
  await purgarCapturasRevisadas(new Date())

  const params = await searchParams
  const estado = uno(params.estado, ['nuevo', 'revisado'] as const) ?? 'nuevo'
  const tipo = uno(params.tipo, ['falla', 'idea', 'captura'] as const)
  const { filas, nuevos, revisados } = await feedbackRecibidos(estado)

  const ahora = new Date()
  const comentarios: Comentario[] = filas
    .filter((f) =>
      tipo === 'captura' ? !!f.imagenUrl : tipo ? f.tipo === tipo : true
    )
    .map((f) => ({
      id: f.id,
      autor: f.autorNombre?.trim() || 'Sin nombre',
      quien: [f.autorRol ? (ROL[f.autorRol] ?? null) : null, f.coroNombre ?? 'sin coro']
        .filter(Boolean)
        .join(' · '),
      tipo: f.tipo,
      texto: f.texto,
      ruta: f.ruta,
      contexto: f.contexto,
      imagenUrl: f.imagenUrl,
      estado: f.estado,
      creadoEn: f.creadoEn,
      revisadoEn: f.revisadoEn,
      cuando: cuandoFue(f.creadoEn, ahora),
      enviado: momentoExacto(f.creadoEn),
      revisado: f.revisadoEn ? momentoExacto(f.revisadoEn) : null,
    }))

  const href = (e: 'nuevo' | 'revisado', t: Filtro) => {
    const q = new URLSearchParams()
    if (e === 'revisado') q.set('estado', e)
    if (t) q.set('tipo', t)
    const s = q.toString()
    return `/feedback/recibidos${s ? `?${s}` : ''}`
  }

  const vacio =
    filas.length === 0
      ? estado === 'nuevo'
        ? 'No hay comentarios nuevos.'
        : 'Todavía no revisas ningún comentario.'
      : 'Ningún comentario calza con este filtro.'

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-2 pb-10 lg:max-w-[1440px] lg:px-8">
        <Bandeja
          key={`${estado}-${tipo ?? 'todos'}`}
          comentarios={comentarios}
          estado={estado}
          vacio={vacio}
          encabezado={
            <>
              <h1 className="titulo-pantalla mt-3 leading-tight lg:text-[1.625rem]">
                Comentarios recibidos
              </h1>

              <nav aria-label="Qué comentarios ver" className="mt-3 flex gap-5 border-b border-borde">
                <Pestana href={href('nuevo', tipo)} activa={estado === 'nuevo'}>
                  Nuevos · {nuevos}
                </Pestana>
                <Pestana href={href('revisado', tipo)} activa={estado === 'revisado'}>
                  Revisados · {revisados}
                </Pestana>
              </nav>

              <nav aria-label="Filtrar por tipo" className="mt-3 flex flex-wrap gap-1.5">
                <PastillaFiltro href={href(estado, null)} activo={!tipo}>
                  Todos
                </PastillaFiltro>
                <PastillaFiltro href={href(estado, 'falla')} activo={tipo === 'falla'}>
                  Algo falla
                </PastillaFiltro>
                <PastillaFiltro href={href(estado, 'idea')} activo={tipo === 'idea'}>
                  Una idea
                </PastillaFiltro>
                <PastillaFiltro href={href(estado, 'captura')} activo={tipo === 'captura'}>
                  Con captura
                </PastillaFiltro>
              </nav>
            </>
          }
        />
      </main>
    </>
  )
}

function Pestana({ href, activa, children }: { href: string; activa: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={activa ? 'page' : undefined}
      className={`tactil -mb-px flex items-center border-b-2 text-[15px] ${
        activa
          ? 'border-texto font-bold text-texto'
          : 'border-transparent text-texto-tenue hover:text-texto'
      }`}
    >
      {children}
    </Link>
  )
}

function PastillaFiltro({ href, activo, children }: { href: string; activo: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={activo ? 'true' : undefined}
      className={`tactil inline-flex items-center rounded-full border px-3 text-sm ${
        activo
          ? 'border-texto bg-texto font-bold text-fondo'
          : 'border-borde-fuerte text-texto hover:bg-superficie'
      }`}
    >
      {children}
    </Link>
  )
}
