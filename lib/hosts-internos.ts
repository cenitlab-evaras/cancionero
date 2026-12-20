import dns from 'node:dns'
import { leerHostsInternos } from '@/lib/motores/hosts-internos'

/**
 * Hace en el proceso lo que hacía el ExtraHosts del contenedor: resolver
 * ciertos hosts a una IP fija sin pasar por el DNS.
 *
 * `net.connect` (y con él el `fetch` de Node que usa el cliente de Supabase)
 * llama a `dns.lookup` al conectar, así que basta con envolverlo. El nombre del
 * host no cambia: el TLS sigue validando el certificado de
 * `supabase.cenitlab.cl`, solo cambia por dónde viajan los paquetes.
 * Sin `HOSTS_INTERNOS` no toca nada.
 */
export function instalarHostsInternos(valor = process.env.HOSTS_INTERNOS): number {
  const hosts = leerHostsInternos(valor)
  if (hosts.size === 0) return 0

  const original = dns.lookup
  const envuelto = function (
    hostname: string,
    opciones: unknown,
    callback?: unknown
  ): void {
    const ip = typeof hostname === 'string' ? hosts.get(hostname.toLowerCase()) : undefined
    const cb = (typeof opciones === 'function' ? opciones : callback) as (
      err: NodeJS.ErrnoException | null,
      address: string | dns.LookupAddress[],
      family?: number
    ) => void
    if (!ip) {
      return (original as (...a: unknown[]) => void)(hostname, opciones, callback)
    }
    const todas = typeof opciones === 'object' && opciones !== null && 'all' in opciones && opciones.all
    process.nextTick(() =>
      todas ? cb(null, [{ address: ip, family: 4 }]) : cb(null, ip, 4)
    )
  }
  dns.lookup = envuelto as typeof dns.lookup
  return hosts.size
}
