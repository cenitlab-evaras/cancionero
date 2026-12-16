/**
 * La acción principal de Mi misa (dirección Escenario, 2026-12-16).
 *
 * Con cantos, la portada tiene un solo botón héroe: «Empezar», que entra al
 * primer canto de la misa con su momento y título a la vista. Sin cantos no hay
 * a dónde empezar: la portada lo dice en vez de ofrecer un botón muerto.
 */
export type AccionDeMisa =
  | { tipo: 'empezar'; href: string; etiqueta: string }
  | { tipo: 'vacia' }

export function accionPrincipal(misa: {
  id: string
  cantos: { id: string; titulo: string; momentoNombre: string }[]
}): AccionDeMisa {
  const primero = misa.cantos[0]
  if (!primero) return { tipo: 'vacia' }
  return {
    tipo: 'empezar',
    href: `/misas/${misa.id}/${primero.id}`,
    etiqueta: `${primero.momentoNombre} · ${primero.titulo}`,
  }
}
