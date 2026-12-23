import VistaSinConexion from './vista'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Sin conexión') }

/**
 * La página que el service worker (`public/sw.js`) guarda y muestra cuando otra
 * no carga por falta de señal (piloto, P17). No lee sesión ni base: lo que
 * dibuja está en el teléfono. Abierta con señal, igual muestra lo guardado.
 */
export default function SinConexionPage() {
  return <VistaSinConexion />
}
