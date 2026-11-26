import type { Rol, RolLocal } from '@/lib/permisos'

export type Modo = 'simple' | 'normal'
export type ModoGuardado = Modo | null

/**
 * El modo efectivo de la app (2026-11-25).
 *
 * El admin de instalación y el director del coro siempre ven la app completa:
 * el simple es para quien solo lee e inscribe, y esconderle herramientas al
 * director sería la peor forma de simplificarle la vida. Sin coro activo no hay
 * perfil local que simplificar, así que cae en normal aunque tenga `simple`
 * guardado. La elección explícita del miembro manda; sin elección, simple.
 */
export function modoEfectivo({
  rol,
  rolLocal,
  guardado,
}: {
  rol: Rol
  rolLocal: RolLocal | null
  guardado: ModoGuardado
}): Modo {
  if (rol === 'admin') return 'normal'
  if (rolLocal !== 'miembro') return 'normal'
  return guardado ?? 'simple'
}
