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
 *
 * Cuando el origen es una búsqueda (`buscar`, `favoritas`), el término viaja en
 * `q` y vuelve con él: recargar o volver no lo pierde (spec §Interacción). Se
 * codifica acá, una sola vez, para que el enlace sea seguro en la URL.
 */
export function volverDeLectura(
  desde: string | undefined,
  nivel: Nivel,
  rolLocal: 'miembro' | 'director',
  q?: string
): {
  href: string
  etiqueta: string
} {
  const conTermino = (base: string) => (q ? `${base}?q=${encodeURIComponent(q)}` : base)
  switch (desde) {
    case 'favoritas':
      return { href: conTermino('/favoritas'), etiqueta: 'Volver a tus favoritas' }
    case 'buscar':
      return { href: conTermino('/buscar'), etiqueta: 'Volver a la búsqueda' }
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
