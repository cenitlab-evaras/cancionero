import VistaSinConexion from './vista'

export const metadata = { title: 'Sin conexión · Cancionero' }

/**
 * La página que el service worker (`public/sw.js`) guarda y muestra cuando otra
 * no carga por falta de señal (piloto, P17). No lee sesión ni base: lo que
 * dibuja está en el teléfono. Abierta con señal, igual muestra lo guardado.
 */
export default function SinConexionPage() {
  return <VistaSinConexion />
}
