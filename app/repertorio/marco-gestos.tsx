import type { ReactNode } from 'react'
import type { AccionGesto, LadoGesto } from '@/lib/motores/gestos-repertorio'
import { IconoArchivo, IconoCelebracion, IconoExterno, IconoFavorito, IconoReloj } from '@/app/componentes/iconos'
import { ANCHO_GESTO } from './gestos-constantes'

/**
 * El marco de gestos de una fila del repertorio (2026-12-27, gestos
 * configurables): el frente que se desliza y, detrás, un botón por lado con la
 * acción que la persona eligió en su Perfil.
 *
 * Sin hooks a propósito: lo pinta el servidor en las dos vistas («Por momento»
 * y «Todas») y UN controlador por lista (`GestosDeLista`) mueve el frente,
 * descubre el botón, corre la acción y reconoce la presión larga (favorita).
 *
 * El estado que la fila puede cambiar sin recargar —favorita, en ensayo— va
 * en atributos `data-*` del marco y el CSS decide qué se ve: así el controlador
 * lo pinta al instante y `router.refresh()` luego lo confirma.
 *
 * Deslizar a la DERECHA mueve el frente a la derecha y descubre el botón de la
 * izquierda (acción «derecha»); a la izquierda, el de la derecha.
 */
export type GestosDeFila = Record<LadoGesto, AccionGesto>

export default function MarcoGestos({
  canto,
  gestos,
  children,
  className = '',
}: {
  canto: { id: string; titulo: string; favorita: boolean; enEnsayo: boolean }
  gestos: GestosDeFila
  children: ReactNode
  /** Clases del frente (la fila que se desliza). */
  className?: string
}) {
  return (
    <div
      data-fila-canto
      data-canto={canto.id}
      data-titulo={canto.titulo}
      data-favorita={canto.favorita ? 'si' : 'no'}
      data-ensayo={canto.enEnsayo ? 'si' : 'no'}
      // Sin el menú de «abrir enlace / vista previa» de iOS ni la selección de
      // texto: la presión larga es la favorita.
      className="group/fila relative overflow-hidden select-none [-webkit-touch-callout:none]"
    >
      {gestos.derecha !== 'ninguna' && <BotonGesto lado="derecha" accion={gestos.derecha} cantoId={canto.id} />}
      {gestos.izquierda !== 'ninguna' && (
        <BotonGesto lado="izquierda" accion={gestos.izquierda} cantoId={canto.id} />
      )}
      <div
        data-frente
        className={`relative flex items-center gap-1 bg-fondo ${className}`}
        style={{ touchAction: 'pan-y', transition: 'transform var(--transicion)' }}
      >
        {children}
      </div>
    </div>
  )
}

/** El corazón junto al título: lo muestra el `data-favorita` del marco. */
export function CorazonFila({ visible }: { visible: boolean }) {
  return (
    <IconoFavorito
      tamano={14}
      aria-label="Favorita"
      aria-hidden={false}
      role="img"
      data-corazon
      className={`shrink-0 text-texto [&_path]:fill-current ${
        visible ? 'group-data-[favorita=no]/fila:hidden' : 'hidden group-data-[favorita=si]/fila:block'
      }`}
    />
  )
}

function BotonGesto({ lado, accion, cantoId }: { lado: LadoGesto; accion: AccionGesto; cantoId: string }) {
  const peligro = accion === 'archivar'
  return (
    <button
      type="button"
      data-accion={accion}
      data-lado={lado}
      data-canto={cantoId}
      tabIndex={-1}
      aria-hidden="true"
      style={{ width: ANCHO_GESTO }}
      className={`group/boton absolute inset-y-0 flex flex-col items-center justify-center gap-0.5 px-2 text-center text-[13px] leading-tight font-bold ${
        lado === 'derecha' ? 'left-0' : 'right-0'
      } ${peligro ? 'bg-peligro text-sobre-peligro' : 'bg-superficie-alta text-texto'}`}
    >
      <ContenidoBoton accion={accion} />
    </button>
  )
}

function ContenidoBoton({ accion }: { accion: AccionGesto }) {
  switch (accion) {
    case 'favorita':
      return (
        <>
          <IconoFavorito tamano={18} aria-hidden className="group-data-[favorita=si]/fila:[&_path]:fill-current" />
          <span className="group-data-[favorita=si]/fila:hidden">Favorita</span>
          <span className="hidden group-data-[favorita=si]/fila:inline">Quitar favorita</span>
        </>
      )
    case 'compartir':
      return (
        <>
          <IconoExterno tamano={18} aria-hidden />
          <span>Compartir</span>
        </>
      )
    case 'proxima_celebracion':
      return (
        <>
          <IconoCelebracion tamano={18} aria-hidden />
          <span>Próxima celebración</span>
        </>
      )
    case 'ensayo':
      return (
        <>
          <IconoReloj tamano={18} aria-hidden />
          <span className="group-data-[ensayo=si]/fila:hidden">En ensayo</span>
          <span className="hidden group-data-[ensayo=si]/fila:inline">Marcar lista</span>
        </>
      )
    case 'archivar':
      return (
        <>
          <IconoArchivo tamano={18} aria-hidden />
          {/* El segundo toque confirma: el controlador pone `data-confirmar`. */}
          <span className="group-data-[confirmar=si]/boton:hidden">Archivar</span>
          <span className="hidden group-data-[confirmar=si]/boton:inline">¿Archivar? Toca de nuevo</span>
        </>
      )
    default:
      return null
  }
}
