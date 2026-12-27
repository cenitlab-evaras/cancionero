import { puede, type Sujeto } from '@/lib/permisos'
import type { PermisosGesto } from '@/lib/motores/gestos-repertorio'

/**
 * Lo que el rol permite en los gestos de la fila (2026-12-27): el puente entre
 * la matriz de `permisos.ts` y el motor puro de gestos. Las mismas capacidades
 * que vuelven a comprobar las server actions de cada gesto.
 */
export function permisosDeGesto(sujeto: Sujeto): PermisosGesto {
  return {
    proximaCelebracion: puede(sujeto, 'asignar_cantos_misa'),
    ensayo: puede(sujeto, 'editar_canto'),
    archivar: puede(sujeto, 'archivar_canto'),
  }
}
