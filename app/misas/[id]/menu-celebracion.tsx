'use client'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconoArchivo, IconoLugar, IconoMasOpciones, IconoRepertorio } from '@/app/componentes/iconos'
import { useAccionesCelebracion } from './acciones-celebracion'
import { BOTON_ICONO } from './botones'

/**
 * «⋯» — lo que el director hace de vez en cuando con la celebración
 * (dirección B, 2026-12-25). Reemplaza al lápiz mudo de `ContextoMisa`, que
 * abría un diálogo para editar solo el lugar y parecía un segundo «Editar».
 *
 * Archivar va separado y en el color de peligro; antes de que la celebración
 * pase queda deshabilitado y dice por qué, en vez de desaparecer.
 */
export default function MenuCelebracion({
  lugar,
  partesDeLecturas,
  yaPaso,
}: {
  lugar: string | null
  partesDeLecturas: number
  yaPaso: boolean
}) {
  const { abrirLugar, abrirLecturas, abrirArchivar } = useAccionesCelebracion()
  const conLugar = !!lugar?.trim()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Más acciones" className={BOTON_ICONO}>
        <IconoMasOpciones tamano={20} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-auto min-w-[260px] max-w-[calc(100vw-2rem)]">
        <DropdownMenuItem onClick={abrirLugar}>
          <IconoLugar tamano={20} />
          <Rotulo
            titulo={conLugar ? 'Cambiar lugar' : 'Agregar lugar'}
            detalle={conLugar ? lugar!.trim() : 'Sin indicar'}
          />
        </DropdownMenuItem>
        <DropdownMenuItem onClick={abrirLecturas}>
          <IconoRepertorio tamano={20} />
          <Rotulo
            titulo={partesDeLecturas > 0 ? 'Editar lecturas' : 'Agregar lecturas'}
            detalle={
              partesDeLecturas > 0
                ? `${partesDeLecturas} ${partesDeLecturas === 1 ? 'parte' : 'partes'}`
                : 'Primera, salmo, segunda, evangelio'
            }
          />
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={!yaPaso} onClick={abrirArchivar}>
          <IconoArchivo tamano={20} />
          <Rotulo
            titulo="Archivar celebración"
            detalle={yaPaso ? 'Sale del calendario; queda de respaldo' : 'Disponible cuando ya pasó'}
          />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Rotulo({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <span className="min-w-0">
      <span className="block">{titulo}</span>
      <span className="block truncate text-[0.8125rem] text-texto-tenue">{detalle}</span>
    </span>
  )
}
