'use client'

import { useState } from 'react'
import type { LecturaGuardada } from '@/lib/datos/lecturas'
import { NOMBRE_DE_PARTE } from '@/lib/motores/lecturas'
import { IconoAgregar, IconoEditar, IconoRepertorio } from '@/app/componentes/iconos'
import Lector, { ROTULO_CORTO } from './lector'
import Vacio from '../vacio'
import { useAccionesCelebracion } from '../acciones-celebracion'
import { BOTON_CONTORNO, BOTON_FANTASMA } from '../botones'

/**
 * La pestaña Lecturas de la celebración — H30, dirección C (2026-12-25).
 *
 * Las referencias y dos puertas: «Leer las lecturas» (el lector) y «Editar»
 * (el editor, solo para el director). El editor vive en `AccionesCelebracion`,
 * porque también se abre desde «⋯». Sin lecturas, el estado vacío explica por
 * qué y solo el director ve «Agregar lecturas».
 */
export default function BloqueLecturas({
  partes,
  tamanoLetra,
  titulo,
}: {
  partes: LecturaGuardada[]
  tamanoLetra: number
  titulo: string
}) {
  const [leyendo, setLeyendo] = useState(false)
  const { puedeEditar, abrirLecturas } = useAccionesCelebracion()

  if (partes.length === 0) {
    return (
      <Vacio
        icono={<IconoRepertorio tamano={22} />}
        titulo="Sin lecturas"
        accion={
          puedeEditar && (
            <button type="button" onClick={abrirLecturas} className={BOTON_CONTORNO}>
              <IconoAgregar tamano={16} />
              Agregar lecturas
            </button>
          )
        }
      >
        {puedeEditar
          ? 'Agrégalas y el coro podrá leerlas desde aquí durante la celebración.'
          : 'Cuando tu director las agregue, las lees desde aquí.'}
      </Vacio>
    )
  }

  return (
    <>
      <dl className="mt-1 border-t border-borde">
        {partes.map((p) => (
          <div key={p.tipo} className="flex min-h-11 items-baseline gap-3 border-b border-borde py-2.5">
            <dt className="w-[76px] shrink-0 text-sm font-bold text-texto-tenue">{ROTULO_CORTO[p.tipo]}</dt>
            <dd className="m-0 min-w-0 flex-1 truncate text-[0.9375rem]">
              {p.referencia !== '' ? p.referencia : NOMBRE_DE_PARTE[p.tipo]}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setLeyendo(true)} className={BOTON_CONTORNO}>
          <IconoRepertorio tamano={16} />
          Leer las lecturas
        </button>
        {puedeEditar && (
          <button type="button" onClick={abrirLecturas} className={BOTON_FANTASMA}>
            <IconoEditar tamano={16} />
            Editar
          </button>
        )}
      </div>

      <Lector abierto={leyendo} onCerrar={() => setLeyendo(false)} partes={partes} titulo={titulo} tamanoLetra={tamanoLetra} />
    </>
  )
}
