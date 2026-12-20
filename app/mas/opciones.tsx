import Link from 'next/link'
import { Children, type ReactNode } from 'react'
import { IconoSeguir } from '@/app/componentes/iconos'
import TituloSeccion from '@/app/componentes/titulo-seccion'

export type Fila = {
  href: string
  texto: string
  icono: ReactNode
  /** Un dato corto a la derecha, en tenue: «3 esperando». */
  detalle?: string
}

export type Seccion = { titulo: string; filas: Fila[] }

/**
 * «Más»: una lista corta o tres grupos por tarea (2026-12-02).
 *
 * En Fácil y Media sigue siendo una lista sin grupos: son pocas filas. En Alta
 * la lista creció y se agrupa por lo que la persona hace —el coro, su cuenta y
 * la administración—, que era la queja de la crítica: seis filas en una columna
 * sin orden.
 */
export default function Opciones({
  filas,
  secciones,
  salir,
  arriba,
  acciones,
}: {
  /** Lista plana, sin grupos. */
  filas?: Fila[]
  /** Grupos con título. */
  secciones?: Seccion[]
  salir: ReactNode
  /** Lo que va bajo el título (el correo de la cuenta). */
  arriba?: ReactNode
  /** Una fila que no navega sino que actúa. */
  acciones?: ReactNode
}) {
  const idDe = (titulo: string) =>
    `mas-${titulo
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')}`

  const lista = (listaFilas: Fila[]) => (
    <ul className="mt-2 border-t border-borde">
      {listaFilas.map((f) => (
        <li key={f.href} className="border-b border-borde/70">
          <Link
            href={f.href}
            className="tactil -mx-2 flex min-h-14 items-center gap-4 rounded-lg px-2 py-2 hover:bg-superficie"
          >
            <span className="text-texto-tenue">{f.icono}</span>
            <span className="min-w-0 flex-1 truncate">{f.texto}</span>
            {f.detalle && <span className="shrink-0 text-sm text-texto-tenue">{f.detalle}</span>}
            <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
          </Link>
        </li>
      ))}
    </ul>
  )

  return (
    <>
      <h1 className="titulo-pantalla leading-tight">Más</h1>
      {arriba}

      {secciones ? (
        <>
          {secciones
            .filter((s) => s.filas.length > 0)
            .map((s) => (
              <section key={s.titulo} className="mt-7" aria-labelledby={idDe(s.titulo)}>
                <TituloSeccion id={idDe(s.titulo)}>{s.titulo}</TituloSeccion>
                {lista(s.filas)}
              </section>
            ))}
          <ul className="mt-6 border-t border-borde">
            {acciones &&
              Children.toArray(acciones).map((accion, i) => (
                <li key={i} className="border-b border-borde/70">
                  {accion}
                </li>
              ))}
            <li className="pt-4">{salir}</li>
          </ul>
        </>
      ) : (
        <ul className="mt-6 border-t border-borde">
          {(filas ?? []).map((f) => (
            <li key={f.href} className="border-b border-borde/70">
              <Link
                href={f.href}
                className="tactil -mx-2 flex min-h-14 items-center gap-4 rounded-lg px-2 py-2 hover:bg-superficie"
              >
                <span className="text-texto-tenue">{f.icono}</span>
                <span className="min-w-0 flex-1 truncate">{f.texto}</span>
                {f.detalle && <span className="shrink-0 text-sm text-texto-tenue">{f.detalle}</span>}
                <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
              </Link>
            </li>
          ))}
          {acciones &&
            Children.toArray(acciones).map((accion, i) => (
              <li key={i} className="border-b border-borde/70">
                {accion}
              </li>
            ))}
          <li className="pt-4">{salir}</li>
        </ul>
      )}
    </>
  )
}
