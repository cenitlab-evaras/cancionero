import { type Nivel } from './nivel'

/**
 * A dónde vuelve la lectura (2026-12-02).
 *
 * El ← de un canto tiene que devolver al lugar del que se llegó, no siempre al
 * catálogo. El origen viaja en `?desde=` y se valida contra esta lista corta:
 * cualquier otro valor cae en el destino que toca, igual que no traer origen.
 *
 * Sin origen, el destino depende del nivel y del rol (2026-12-05): en Fácil la
 * casa es la portada —«Mi misa» para el miembro, «Hoy» para el director—, y en
 * Media y Alta sigue siendo el catálogo.
 */
export function volverDeLectura(
  desde: string | undefined,
  nivel: Nivel,
  rolLocal: 'miembro' | 'director'
): {
  href: string
  etiqueta: string
} {
  switch (desde) {
    case 'favoritas':
      return { href: '/favoritas', etiqueta: 'Volver a tus favoritas' }
    case 'buscar':
      return { href: '/buscar', etiqueta: 'Volver a la búsqueda' }
    case 'misas':
      return { href: '/misas', etiqueta: 'Volver a las misas' }
    case 'historial':
      return { href: '/historial', etiqueta: 'Volver al historial' }
    case 'sugerencias':
      return { href: '/sugerencias', etiqueta: 'Volver a sugerencias' }
    default:
      if (nivel === 'facil') {
        return rolLocal === 'miembro'
          ? { href: '/', etiqueta: 'Volver a Mi misa' }
          : { href: '/', etiqueta: 'Volver a Hoy' }
      }
      return { href: '/repertorio', etiqueta: 'Volver a las canciones' }
  }
}
