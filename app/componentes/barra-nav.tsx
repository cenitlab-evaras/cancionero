import type { SesionCantoral } from '@/lib/sesion'
import { destinosDeNav, type DestinoNavId } from '@/lib/motores/navegacion'
import {
  IconoAdmin,
  IconoBuscar,
  IconoInicio,
  IconoMas,
  IconoMisas,
  IconoPerfil,
  IconoRepertorio,
} from './iconos'
import DestinosNav, { type DestinoNav } from './destinos-nav'

/**
 * La barra de navegación de abajo (dirección Escenario, 2026-12-16).
 *
 * El miembro tiene cuatro pestañas —Mi misa · Cantar · Buscar · Perfil— y ninguna depende
 * del nivel: el nivel dejó de mostrarse en su interfaz. El director conserva
 * Hoy · Cantar · Misas · Perfil; el admin sin coro, Cuentas y coros · Más.
 *
 * Qué destinos van lo decide `destinosDeNav` (motor puro con tests); acá solo
 * se les pone ícono, texto y href. La seguridad no la decide esto: la deciden
 * la RLS y cada action (§8.3).
 */
const DESTINOS: Record<DestinoNavId, DestinoNav> = {
  'mi-misa': {
    href: '/',
    texto: 'Mi celebración',
    icono: <IconoInicio />,
    exacto: true,
    // La misa, su recorrido y la ejecución se alcanzan desde Mi misa.
    tambien: ['/misas'],
  },
  hoy: { href: '/', texto: 'Hoy', icono: <IconoInicio />, exacto: true },
  // Las canciones del coro, a un toque (pedido del dueño, 2026-12-21).
  cantar: { href: '/repertorio', texto: 'Cantar', icono: <IconoRepertorio /> },
  buscar: { href: '/buscar', texto: 'Buscar', icono: <IconoBuscar /> },
  misas: { href: '/misas', texto: 'Celebraciones', icono: <IconoMisas /> },
  perfil: {
    href: '/mi-perfil',
    texto: 'Perfil',
    icono: <IconoPerfil />,
    tambien: ['/mi-perfil/ficha', '/historial', '/sugerencias'],
  },
  cuentas: { href: '/admin/perfiles', texto: 'Cuentas y coros', icono: <IconoAdmin /> },
  mas: {
    href: '/mas',
    texto: 'Más',
    icono: <IconoMas />,
    // «Más» queda activo en todo lo que se alcanza desde ahí.
    tambien: [
      '/buscar',
      '/favoritas',
      '/mi-perfil',
      '/coros',
      '/historial',
      '/sugerencias',
      '/coro',
      '/admin',
      '/herramientas',
    ],
  },
}

export default function BarraNav({ sesion }: { sesion: SesionCantoral }) {
  const ids = destinosDeNav(sesion.sujeto, !!sesion.coroActivo)
  return <DestinosNav destinos={ids.map((id) => DESTINOS[id])} />
}
