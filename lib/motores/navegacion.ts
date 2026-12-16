/**
 * Qué destinos van en la barra de abajo (dirección Escenario, 2026-12-16).
 *
 * El miembro tiene tres pestañas —Mi misa · Buscar · Perfil— y ninguna depende
 * del nivel: los niveles dejaron de mostrarse en su interfaz. El director
 * conserva su casa (Hoy) y Misas; los dos comparten Perfil. El admin sin coro
 * no usa el shell del coro: Cuentas y coros · Más, como siempre.
 *
 * Es una función pura: entra el sujeto y si hay coro activo, sale la lista de
 * ids. La barra solo les pone ícono, texto y href.
 */
import { puede, type Sujeto } from '../permisos'

export type DestinoNavId =
  | 'mi-misa'
  | 'hoy'
  | 'buscar'
  | 'misas'
  | 'perfil'
  | 'mas'
  | 'cuentas'

export function destinosDeNav(sujeto: Sujeto, conCoro: boolean): DestinoNavId[] {
  if (sujeto.rol === 'admin' && !conCoro) return ['cuentas', 'mas']
  if (conCoro && puede(sujeto, 'ver_repertorio')) {
    return sujeto.rolLocal === 'miembro'
      ? ['mi-misa', 'buscar', 'perfil']
      : ['hoy', 'misas', 'perfil']
  }
  return ['mas']
}
