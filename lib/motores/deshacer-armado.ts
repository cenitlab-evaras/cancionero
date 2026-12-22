/**
 * «Deshacer» del armador de la misa (piloto, 2026-12-22: P16 del grilling).
 *
 * Motor PURO: dado el último cambio y lo que la misa tiene AHORA, dice qué
 * acción lo revierte. Se mira el estado actual porque entre el cambio y el
 * toque en «Deshacer» la página se refrescó: si otro ya quitó o volvió a poner
 * ese canto, deshacer no debe duplicarlo ni fallar.
 *
 * Solo se deshace el ÚLTIMO agregar o quitar. Subir, bajar y el tono ya se
 * revierten con el botón opuesto, a la vista.
 */

export type CambioDelArmado =
  | { tipo: 'agregado'; cantoId: string; titulo: string; momentoNombre: string }
  | {
      tipo: 'quitado'
      cantoId: string
      momentoId: string
      titulo: string
      momentoNombre: string
      /** El tono fijado que tenía en esta misa: vuelve con él. */
      tonoDeMisa: number | null
    }

export type Reversion =
  | { tipo: 'quitar'; filaId: string }
  | { tipo: 'agregar'; cantoId: string; momentoId: string; transposicion: number | null }

export function comoDeshacer(
  cambio: CambioDelArmado,
  asignados: readonly { id: string; cantoId: string }[]
): Reversion | null {
  const fila = asignados.find((a) => a.cantoId === cambio.cantoId)
  if (cambio.tipo === 'agregado') return fila ? { tipo: 'quitar', filaId: fila.id } : null
  if (fila) return null
  return {
    tipo: 'agregar',
    cantoId: cambio.cantoId,
    momentoId: cambio.momentoId,
    transposicion: cambio.tonoDeMisa,
  }
}

export function avisoDelCambio(cambio: CambioDelArmado): string {
  return cambio.tipo === 'agregado'
    ? `Agregaste «${cambio.titulo}» en ${cambio.momentoNombre}`
    : `Quitaste «${cambio.titulo}» de ${cambio.momentoNombre}`
}
