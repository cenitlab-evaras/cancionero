'use client'

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import type { LecturaGuardada } from '@/lib/datos/lecturas'
import EditorLugar from './editor-lugar'
import ArchivarMisa from './archivar'
import Editor from './lecturas/editor'

/**
 * Las acciones del director sobre una celebración, a mano desde cualquier
 * lugar de la hoja (dirección B, 2026-12-25).
 *
 * «Cambiar lugar» vive en Detalles y en «⋯»; «Agregar/Editar lecturas», en la
 * sección Lecturas y en «⋯»; «Archivar», solo en «⋯». Cada diálogo existe una
 * sola vez, acá, y los botones solo piden abrirlo. Para el miembro no se monta
 * ninguno: `puedeEditar` en falso deja los `abrir*` sin efecto, y la pantalla
 * tampoco dibuja los botones (la RLS es la seguridad; esto es la interfaz).
 */

type Acciones = {
  puedeEditar: boolean
  abrirLugar: () => void
  abrirLecturas: () => void
  abrirArchivar: () => void
}

const Contexto = createContext<Acciones>({
  puedeEditar: false,
  abrirLugar: () => {},
  abrirLecturas: () => {},
  abrirArchivar: () => {},
})

export function useAccionesCelebracion(): Acciones {
  return useContext(Contexto)
}

type Abierto = 'lugar' | 'lecturas' | 'archivar' | null

export default function AccionesCelebracion({
  misaId,
  fecha,
  lugar,
  lecturas,
  puedeEditar,
  yaPaso,
  children,
}: {
  misaId: string
  fecha: string | null
  lugar: string | null
  lecturas: LecturaGuardada[]
  puedeEditar: boolean
  /** Archivar solo se ofrece para una celebración que ya pasó. */
  yaPaso: boolean
  children: ReactNode
}) {
  const [abierto, setAbierto] = useState<Abierto>(null)

  const acciones = useMemo<Acciones>(() => {
    // El menú «⋯» devuelve el foco a su botón al cerrarse; el diálogo se abre
    // en el cuadro siguiente para que su `showModal` se quede con el foco.
    const abrir = (cual: Exclude<Abierto, null>) => {
      if (!puedeEditar || (cual === 'archivar' && !yaPaso)) return
      requestAnimationFrame(() => setAbierto(cual))
    }
    return {
      puedeEditar,
      abrirLugar: () => abrir('lugar'),
      abrirLecturas: () => abrir('lecturas'),
      abrirArchivar: () => abrir('archivar'),
    }
  }, [puedeEditar, yaPaso])
  const cerrar = () => setAbierto(null)

  return (
    <Contexto.Provider value={acciones}>
      {children}
      {puedeEditar && (
        <>
          <EditorLugar misaId={misaId} lugar={lugar} abierto={abierto === 'lugar'} onCerrar={cerrar} />
          {/* El editor de lecturas se monta al abrirse, como antes: arma su
              estado con las partes guardadas cada vez. */}
          {abierto === 'lecturas' && (
            <Editor misaId={misaId} fecha={fecha} partes={lecturas} onCerrar={cerrar} />
          )}
          {yaPaso && <ArchivarMisa misaId={misaId} abierto={abierto === 'archivar'} onCerrar={cerrar} />}
        </>
      )}
    </Contexto.Provider>
  )
}
