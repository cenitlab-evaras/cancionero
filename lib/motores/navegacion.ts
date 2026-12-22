/**
 * Qué destinos van en la barra de abajo (dirección Escenario, 2026-12-16).
 *
 * El miembro tiene cuatro pestañas —Mi misa · Cantar · Buscar · Perfil— y ninguna depende
 * del nivel: los niveles dejaron de mostrarse en su interfaz. El director
 * conserva su casa (Hoy), Cantar (las canciones, 2026-12-21) y Misas; los dos comparten Perfil. El admin sin coro
 * no usa el shell del coro: Cuentas y coros · Más, como siempre.
 *
 * Es una función pura: entra el sujeto y si hay coro activo, sale la lista de
 * ids. La barra solo les pone ícono, texto y href.
 */
import { puede, type Sujeto } from '../permisos'

export type DestinoNavId =
  | 'mi-misa'
  | 'hoy'
  | 'cantar'
  | 'buscar'
  | 'misas'
  | 'perfil'
  | 'mas'
  | 'cuentas'

export function destinosDeNav(sujeto: Sujeto, conCoro: boolean): DestinoNavId[] {
  if (sujeto.rol === 'admin' && !conCoro) return ['cuentas', 'mas']
  if (conCoro && puede(sujeto, 'ver_repertorio')) {
    return sujeto.rolLocal === 'miembro'
      ? ['mi-misa', 'cantar', 'buscar', 'perfil']
      : ['hoy', 'cantar', 'misas', 'perfil']
  }
  return ['mas']
}

/**
 * Las pantallas alcanzables desde el shell del miembro (favoritas, historial,
 * sugerencias, lectura) usan la cabecera Escenario —sin etiqueta de rol ni
 * conmutador de tema— solo si quien mira es miembro con coro activo. El
 * director y el admin conservan la cabecera de gestión.
 */
export function cabeceraEscenario(sujeto: Sujeto, conCoro: boolean): boolean {
  return conCoro && sujeto.rolLocal === 'miembro'
}
