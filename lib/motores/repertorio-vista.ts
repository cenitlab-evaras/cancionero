/**
 * El segmento «Seleccionar» del repertorio (Fase 3): solo tiene sentido con
 * permiso de editar y en la vista «Por momento», que es la única que dibuja
 * casillas de selección múltiple. En «Todas» era un control muerto (recargaba
 * con `seleccion=1` sin mostrar nada).
 */
export function mostrarSeleccionMultiple(
  puedeEditar: boolean,
  vista: 'todas' | undefined
): boolean {
  return puedeEditar && vista !== 'todas'
}
