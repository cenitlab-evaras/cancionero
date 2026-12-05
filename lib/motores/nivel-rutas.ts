import { NIVELES, type Nivel } from './nivel'

/**
 * El mínimo de nivel que pide cada superficie (2026-12-05).
 *
 * El nivel es presentación, no permiso: esta tabla decide qué pantallas se
 * ofrecen con cada profundidad, pero no reemplaza a la RLS ni a `puede()`.
 * Cada superficie pide su mínimo real; no todas piden Media. Lo que se lee o se
 * necesita para cantar —favoritas, Mi perfil, el detalle de una misa y la
 * lectura— queda en Fácil y NUNCA pasa por el portón.
 *
 * El rol local cambia el mínimo porque las dos personas no necesitan lo mismo:
 * el director planifica la misa desde Fácil, y el miembro la consulta.
 */

export type Superficie =
  | 'catalogo'
  | 'misasLista'
  | 'historial'
  | 'sugerencias'
  | 'herramientas'
  | 'miembros'
  | 'archivados'
  | 'favoritas'
  | 'miPerfil'
  | 'misasDetalle'
  | 'lectura'

export type RolLocalSimple = 'miembro' | 'director'

const MINIMOS: Record<Superficie, Record<RolLocalSimple, Nivel>> = {
  catalogo: { miembro: 'media', director: 'media' },
  misasLista: { miembro: 'media', director: 'facil' },
  historial: { miembro: 'alta', director: 'alta' },
  sugerencias: { miembro: 'alta', director: 'alta' },
  herramientas: { miembro: 'alta', director: 'alta' },
  miembros: { miembro: 'alta', director: 'media' },
  archivados: { miembro: 'alta', director: 'alta' },
  favoritas: { miembro: 'facil', director: 'facil' },
  miPerfil: { miembro: 'facil', director: 'facil' },
  misasDetalle: { miembro: 'facil', director: 'facil' },
  lectura: { miembro: 'facil', director: 'facil' },
}

// La profundidad es ordinal: Fácil < Media < Alta. El orden sale de `NIVELES`,
// que es la única lista de niveles del producto.

export function nivelMinimo(superficie: Superficie, rolLocal: RolLocalSimple): Nivel {
  return MINIMOS[superficie][rolLocal]
}

export function nivelPermite(
  nivel: Nivel,
  superficie: Superficie,
  rolLocal: RolLocalSimple
): boolean {
  return NIVELES.indexOf(nivel) >= NIVELES.indexOf(nivelMinimo(superficie, rolLocal))
}
