/**
 * La cabecera de Canciones (`/repertorio`, rediseño 2026-12-27): las pestañas
 * «Por momento · Todas» y la fila de momentos debajo.
 *
 * Puro: sin DOM ni reloj. La página arma los enlaces con `hrefDeVista` y la
 * isla de los momentos le pasa las posiciones medidas a `momentoActivo`.
 */

export type VistaRepertorio = 'momentos' | 'todas'

/**
 * El destino de cada pestaña. Conserva la búsqueda —es lo que la persona
 * escribió— y suelta lo propio de la otra vista: los filtros y la página de
 * «Todas», lo expandido y la selección de «Por momento».
 */
export function hrefDeVista(vista: VistaRepertorio, q: string): string {
  const p = new URLSearchParams()
  if (vista === 'todas') p.set('vista', 'todas')
  const termino = q.trim()
  if (termino) p.set('q', q)
  const qs = p.toString()
  return qs ? `/repertorio?${qs}` : '/repertorio'
}

/**
 * El momento que se está leyendo: la última sección cuyo título ya pasó bajo
 * el borde del bloque pegajoso. Arriba de todo es la primera (aunque su título
 * todavía no llegue al borde) y al fondo de la página, la última: una sección
 * corta al final nunca alcanza el borde.
 *
 * `top` es la distancia del título al borde superior de la ventana, o `null`
 * si la sección no está en la página.
 */
export function momentoActivo(
  secciones: { codigo: string; top: number | null }[],
  borde: number,
  alFondo: boolean
): string | null {
  if (secciones.length === 0) return null
  if (alFondo) return secciones[secciones.length - 1].codigo
  let actual = secciones[0].codigo
  for (const s of secciones) {
    if (s.top !== null && s.top <= borde) actual = s.codigo
  }
  return actual
}
