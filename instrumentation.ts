/**
 * Corre una vez al arrancar el servidor de Next, antes de atender requests.
 *
 * Solo en el runtime de Node: instala `HOSTS_INTERNOS` (ver
 * `lib/hosts-internos.ts`), el reemplazo del ExtraHosts que Dokploy borra en
 * cada deploy.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { instalarHostsInternos } = await import('@/lib/hosts-internos')
  const cuantos = instalarHostsInternos()
  if (cuantos > 0) console.log(`[hosts-internos] ${cuantos} host(s) resueltos por la red interna`)
}
