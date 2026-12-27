/**
 * Los gestos de la fila del repertorio, configurables por persona
 * (docs/superpowers/specs/2026-12-27-gestos-repertorio-design.md).
 *
 * Motor puro: entra lo que la persona guardó (o nada) y lo que su rol permite
 * —ya calculado con `puede(...)`—, y sale la acción que corre cada gesto. Sin
 * sesión, sin red. Seguro para el cliente.
 *
 * La lista de acciones es CERRADA y coincide con el check de
 * `preferencias_perfil.gesto_derecha/gesto_izquierda`. Para sumar una (p. ej.
 * «agregar a un cancionero mío», cuando existan los cancioneros) se agrega acá,
 * en el check de una migración nueva y en el test.
 */

export const ACCIONES_GESTO = [
  'favorita',
  'compartir',
  'proxima_celebracion',
  'ensayo',
  'archivar',
  'ninguna',
] as const

export type AccionGesto = (typeof ACCIONES_GESTO)[number]

export type LadoGesto = 'derecha' | 'izquierda'

/** Lo que el rol permite, calculado con `puede(...)` en el servidor. */
export type PermisosGesto = {
  /** `asignar_cantos_misa` */
  proximaCelebracion: boolean
  /** `editar_canto` */
  ensayo: boolean
  /** `archivar_canto` */
  archivar: boolean
}

export const ETIQUETAS_GESTO: Record<AccionGesto, string> = {
  favorita: 'Favorita sí/no',
  compartir: 'Compartir el canto',
  proxima_celebracion: 'Agregar a la próxima celebración',
  ensayo: 'Marcar en ensayo / listo',
  archivar: 'Archivar',
  ninguna: 'Ninguna',
}

export function esAccionGesto(valor: unknown): valor is AccionGesto {
  return typeof valor === 'string' && (ACCIONES_GESTO as readonly string[]).includes(valor)
}

function permitida(accion: AccionGesto, p: PermisosGesto): boolean {
  switch (accion) {
    case 'proxima_celebracion':
      return p.proximaCelebracion
    case 'ensayo':
      return p.ensayo
    case 'archivar':
      return p.archivar
    default:
      return true
  }
}

/** Las acciones que este rol puede elegir, en el orden en que se ofrecen. */
export function opcionesDeGesto(p: PermisosGesto): { valor: AccionGesto; etiqueta: string }[] {
  return ACCIONES_GESTO.filter((a) => permitida(a, p)).map((valor) => ({
    valor,
    etiqueta: ETIQUETAS_GESTO[valor],
  }))
}

/**
 * Lo que hace cada gesto si la persona no eligió: lo de siempre para el
 * director (→ próxima celebración, ← archivar) y favorita para el miembro.
 * Nunca una acción que el rol no tiene.
 */
export function gestoPorDefecto(lado: LadoGesto, p: PermisosGesto): AccionGesto {
  if (lado === 'derecha') return p.proximaCelebracion ? 'proxima_celebracion' : 'favorita'
  return p.archivar ? 'archivar' : 'ninguna'
}

/**
 * La acción que corre el gesto: la preferida si existe y el rol la permite;
 * si no, el defecto. Quien dejó de dirigir no se queda con «Archivar».
 */
export function gestoEfectivo(
  lado: LadoGesto,
  preferida: string | null | undefined,
  p: PermisosGesto
): AccionGesto {
  if (esAccionGesto(preferida) && permitida(preferida, p)) return preferida
  return gestoPorDefecto(lado, p)
}

export function gestosEfectivos(
  preferidas: { derecha: string | null | undefined; izquierda: string | null | undefined },
  p: PermisosGesto
): Record<LadoGesto, AccionGesto> {
  return {
    derecha: gestoEfectivo('derecha', preferidas.derecha, p),
    izquierda: gestoEfectivo('izquierda', preferidas.izquierda, p),
  }
}
