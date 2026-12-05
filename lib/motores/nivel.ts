import type { Rol, RolLocal } from '@/lib/permisos'

export const NIVELES = ['facil', 'media', 'alta'] as const
export type Nivel = (typeof NIVELES)[number]
export type NivelGuardado = Nivel | null

export function esNivelValido(valor: string | null | undefined): valor is Nivel {
  return valor === 'facil' || valor === 'media' || valor === 'alta'
}

export function nivelEfectivo({
  rol,
  rolLocal,
  guardado,
}: {
  rol: Rol
  rolLocal: RolLocal | null
  guardado: NivelGuardado
}): Nivel {
  // El admin sin coro no tiene control para deshacer una elección y su
  // superficie es la instalación: su nivel es Alta fijo.
  if (rol === 'admin' && rolLocal === null) return 'alta'
  if (guardado) return guardado
  if (rol === 'admin') return 'alta'
  if (rolLocal === 'director') return 'alta'
  if (rolLocal === 'miembro') return 'facil'
  return 'media'
}
