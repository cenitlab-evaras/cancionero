/**
 * A dónde vuelve la lectura (2026-12-02).
 *
 * El ← de un canto tiene que devolver al lugar del que se llegó, no siempre al
 * catálogo. El origen viaja en `?desde=` y se valida contra esta lista corta:
 * cualquier otro valor cae en las canciones, igual que no traer origen.
 */
export function volverDeLectura(desde: string | undefined): {
  href: string
  etiqueta: string
} {
  switch (desde) {
    case 'favoritas':
      return { href: '/favoritas', etiqueta: 'Volver a tus favoritas' }
    case 'misas':
      return { href: '/misas', etiqueta: 'Volver a las misas' }
    case 'historial':
      return { href: '/historial', etiqueta: 'Volver al historial' }
    case 'sugerencias':
      return { href: '/sugerencias', etiqueta: 'Volver a sugerencias' }
    default:
      return { href: '/repertorio', etiqueta: 'Volver a las canciones' }
  }
}
