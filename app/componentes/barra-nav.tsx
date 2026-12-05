import type { SesionCantoral } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { IconoAdmin, IconoInicio, IconoMas, IconoMisas, IconoRepertorio } from './iconos'
import DestinosNav, { type DestinoNav } from './destinos-nav'

/**
 * La barra de navegación de abajo: cuatro destinos con ícono y texto.
 *
 * PRODUCT.md tenía «pestañas abajo» entre las anti-referencias, por OpenChord:
 * Material genérico, acento rojo, sombras. El dueño la pidió el 2026-10-17 por
 * lo que el producto ya decía de sí mismo —«diseñar para la mano ocupada»—, y
 * lo que se evita ahora es aquel ESTILO, no la posición: sin sombra, sin
 * elevación, sin color salvo el lugar activo, y con texto siempre visible.
 *
 * Cuatro y no más (≤4 opciones por decisión). Lo que no entra vive en «Más».
 * La seguridad no la decide esto: la deciden la RLS y cada action (§8.3).
 */
export default function BarraNav({ sesion }: { sesion: SesionCantoral }) {
  const destinos: DestinoNav[] = []

  // El miembro en nivel Fácil tiene dos tareas —saber a qué misa va y leer— y
  // tres destinos: Mi misa, Misas y Más. El catálogo completo no se promociona
  // (2026-11-25); una URL vieja sigue funcionando igual.
  if (sesion.nivel === 'facil') {
    return (
      <DestinosNav
        destinos={[
          { href: '/', texto: 'Mi misa', icono: <IconoInicio />, exacto: true },
          { href: '/misas', texto: 'Misas', icono: <IconoMisas /> },
          {
            href: '/mas',
            texto: 'Más',
            icono: <IconoMas />,
            // Todo lo que se alcanza desde Más deja a Más activo, como en Media y Alta.
            tambien: ['/favoritas', '/mi-perfil', '/coros'],
          },
        ]}
      />
    )
  }

  // El admin sin vínculo no pertenece a ningún coro: no se le pinta el shell
  // del coro con un solo «Más». Su casa es Cuentas y coros; «Más» conserva
  // Mi perfil y Salir (2026-12-02).
  if (sesion.sujeto.rol === 'admin' && !sesion.coroActivo) {
    return (
      <DestinosNav
        destinos={[
          { href: '/admin/perfiles', texto: 'Cuentas y coros', icono: <IconoAdmin /> },
          { href: '/mas', texto: 'Más', icono: <IconoMas />, tambien: ['/mi-perfil', '/coros'] },
        ]}
      />
    )
  }

  if (sesion.coroActivo && puede(sesion.sujeto, 'ver_repertorio')) {
    destinos.push({
      href: '/',
      texto: sesion.sujeto.rolLocal === 'miembro' ? 'Mi misa' : 'Hoy',
      icono: <IconoInicio />,
      exacto: true,
    })
    destinos.push({ href: '/repertorio', texto: 'Canciones', icono: <IconoRepertorio /> })
    destinos.push({ href: '/misas', texto: 'Misas', icono: <IconoMisas /> })
  }
  destinos.push({
    href: '/mas',
    texto: 'Más',
    icono: <IconoMas />,
    // «Más» queda activo en todo lo que se alcanza desde ahí: si no, en
    // /historial ninguna pestaña dice dónde estás (lo marcó la crítica).
    tambien: [
      '/historial',
      '/sugerencias',
      '/coro',
      '/mi-perfil',
      '/admin',
      '/coros',
      '/herramientas',
      '/favoritas',
    ],
  })

  return <DestinosNav destinos={destinos} />
}
