import { isIPv4 } from 'node:net'

/**
 * Lee `HOSTS_INTERNOS` («host:ip», separados por coma), el mismo formato del
 * `--host-add` de Docker.
 *
 * Existe porque Dokploy borra el ExtraHosts del servicio en cada deploy y su
 * interfaz no lo expone: la variable de entorno sí sobrevive. Con
 * `supabase.cenitlab.cl:172.16.1.1` el servidor habla con Supabase por la red
 * interna (5–39 ms) en vez de dar la vuelta por Cloudflare (140–250 ms).
 * Solo IPv4: es lo único que se usa y evita aceptar basura.
 */
export function leerHostsInternos(valor: string | undefined): Map<string, string> {
  const hosts = new Map<string, string>()
  for (const entrada of (valor ?? '').split(',')) {
    const limpia = entrada.trim()
    const corte = limpia.lastIndexOf(':')
    if (corte <= 0) continue
    const host = limpia.slice(0, corte).trim().toLowerCase()
    const ip = limpia.slice(corte + 1).trim()
    if (host && isIPv4(ip)) hosts.set(host, ip)
  }
  return hosts
}
