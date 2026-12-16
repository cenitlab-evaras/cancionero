/**
 * Orden litúrgico de los grupos de momento (dirección Escenario, 2026-12-16).
 *
 * El coro piensa en el orden de la misa —Entrada, Perdón, Gloria, Ofertorio,
 * Santo, Comunión—, no en el orden del catálogo. `repertorioPorMomento` trae
 * cada grupo con su `orden` de la tabla de momentos; acá se ordenan por ese
 * número y se descartan los vacíos sin tocar la entrada.
 */
export function gruposEnOrdenLiturgico<T extends { orden: number; cantos: unknown[] }>(
  grupos: T[]
): T[] {
  return grupos
    .filter((g) => g.cantos.length > 0)
    .slice()
    .sort((a, b) => a.orden - b.orden)
}
