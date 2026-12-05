import type { SesionCantoral } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import {
  IconoAdmin,
  IconoBuscar,
  IconoInicio,
  IconoMas,
  IconoMisas,
  IconoRepertorio,
} from './iconos'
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
 *
 * Desde el 2026-12-05 la barra combina nivel y rol. El nivel es presentación:
 * no cambia permisos ni RLS, solo qué se promociona. En Fácil el miembro tiene
 * su misa, buscar y Más; el director conserva Hoy y las misas. En Media y Alta
 * vuelven las canciones, que el nivel Fácil no promociona (2026-11-25).
 */
export default function BarraNav({ sesion }: { sesion: SesionCantoral }) {
  // El admin sin vínculo no pertenece a ningún coro: no se le pinta el shell
  // del coro con un solo «Más». Su casa es Cuentas y coros; «Más» conserva
  // Mi perfil y Salir (2026-12-02). Sin coro no hay nivel que elegir: Alta fijo.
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

  const destinos: DestinoNav[] = []
  const esMiembro = sesion.sujeto.rolLocal === 'miembro'
  const esFacil = sesion.nivel === 'facil'
  // La portada del miembro Fácil también está activa en Misas: la pestaña
  // «Misas» no existe para él y Mi misa es el camino a la misa del día.
  const home = {
    href: '/',
    texto: esMiembro ? 'Mi misa' : 'Hoy',
    icono: <IconoInicio />,
    exacto: true,
    tambien: esMiembro && esFacil ? ['/misas'] : [],
  }
  let buscarEnBarra = false

  if (sesion.coroActivo && puede(sesion.sujeto, 'ver_repertorio')) {
    destinos.push(home)
    if (esFacil && esMiembro) {
      // El miembro en Fácil busca cantos; no se le promocionan las misas del
      // coro, que ya viven en su portada cuando toca.
      destinos.push({ href: '/buscar', texto: 'Buscar', icono: <IconoBuscar /> })
      buscarEnBarra = true
    } else {
      // En Fácil el director conserva las misas; en Media y Alta ambos roles
      // recuperan el catálogo.
      if (!esFacil) {
        destinos.push({ href: '/repertorio', texto: 'Canciones', icono: <IconoRepertorio /> })
      }
      destinos.push({ href: '/misas', texto: 'Misas', icono: <IconoMisas /> })
    }
  }

  // «Buscar» cuenta como parte de «Más» solo cuando no tiene pestaña propia.
  // Se deriva de si la pestaña se agregó de verdad, no de repetir la condición
  // que la agregó (2026-12-05).
  const buscarEnMas = !buscarEnBarra

  // Sin coro (o sin capacidad de ver el repertorio) queda el respaldo de
  // siempre: solo «Más».
  destinos.push({
    href: '/mas',
    texto: 'Más',
    icono: <IconoMas />,
    // «Más» queda activo en todo lo que se alcanza desde ahí: si no, en
    // /historial ninguna pestaña dice dónde estás (lo marcó la crítica).
    tambien: [
      ...(buscarEnMas ? ['/buscar'] : []),
      '/favoritas',
      '/mi-perfil',
      '/coros',
      '/historial',
      '/sugerencias',
      '/coro',
      '/admin',
      '/herramientas',
    ],
  })

  return <DestinosNav destinos={destinos} />
}
