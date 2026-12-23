import type { MetadataRoute } from 'next'
import { COLOR_BARRA } from './componentes/tema'
import { NOMBRE_APP } from '@/lib/marca'

/**
 * Para «Agregar a pantalla de inicio» (el dueño, 2026-10-17: «quiero ver el
 * logo en mi celular con la app»). Android lee los íconos de acá; el iPhone usa
 * `apple-icon.png`, que Next enlaza solo.
 *
 * El ícono es el de CantaCenit: los arcos de Cenit Lab con la cruz en el cenit
 * (spec 2026-12-23-cantacenit-marca; se genera con `npm run marca:iconos`).
 * El logo de cada coro vive dentro de la app, en la cabecera.
 *
 * Se abre sin la barra del navegador y en el color del tema oscuro, que es el
 * de partida (`layout.tsx`).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NOMBRE_APP,
    short_name: NOMBRE_APP,
    description: 'El repertorio de tu coro, en tu teléfono.',
    lang: 'es',
    start_url: '/',
    display: 'standalone',
    background_color: COLOR_BARRA.oscuro,
    theme_color: COLOR_BARRA.oscuro,
    icons: [
      { src: '/iconos/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/iconos/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      // Con margen: Android puede recortarlo en círculo o en gota sin cortar
      // la cruz ni los arcos.
      { src: '/iconos/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
