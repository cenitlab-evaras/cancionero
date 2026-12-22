/*
 * Service worker del Cancionero — SOLO el respaldo sin señal (piloto, P17).
 *
 * No acelera nada ni guarda páginas con datos: con red todo va al servidor como
 * siempre. Hace dos cosas:
 *   1. Guarda `/sin-conexion` y los archivos que esa página necesita para
 *      pintarse (JS, CSS y fuentes de `/_next/static/`, que no cambian nunca:
 *      llevan su hash en el nombre).
 *   2. Cuando abrir una página falla por falta de red, muestra esa copia, que
 *      dibuja la misa guardada en el teléfono.
 *
 * Las letras viven en `localStorage` (ver `lib/sin-conexion-almacen.ts`), no
 * acá: este archivo nunca ve datos del coro.
 */
const CACHE = 'cancionero-sin-conexion-v1'
const PAGINA = '/sin-conexion'
const ESTATICO = /\/_next\/static\/[^"'\s)\\]+/g

self.addEventListener('install', (evento) => {
  evento.waitUntil(guardarCopia().finally(() => self.skipWaiting()))
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nombres) => Promise.all(nombres.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  )
})

// La página de la misa lo pide al abrirse con señal: así la copia sigue la
// última versión desplegada.
self.addEventListener('message', (evento) => {
  if (evento.data === 'refrescar') evento.waitUntil(guardarCopia())
})

async function guardarCopia() {
  try {
    const respuesta = await fetch(PAGINA, { cache: 'no-store', credentials: 'same-origin' })
    if (!respuesta.ok) return
    const html = await respuesta.clone().text()
    const cache = await caches.open(CACHE)
    // Sin la consulta (`?dpl=`): la ruta con hash ya identifica el archivo.
    const sinConsulta = (u) => u.split('?')[0]
    const archivos = new Set((html.match(ESTATICO) ?? []).map(sinConsulta))
    // Las fuentes y lo que pida el CSS: sin ellas el cifrado pierde la monoespaciada.
    for (const css of [...archivos].filter((u) => u.endsWith('.css'))) {
      const texto = await traer(cache, css).then((r) => (r ? r.clone().text() : ''))
      // `url(../media/x.woff2)`: relativas al CSS, se resuelven contra él.
      for (const [, crudo] of texto.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
        if (crudo.startsWith('data:')) continue
        const ruta = new URL(crudo, self.location.origin + css).pathname
        if (ruta.startsWith('/_next/static/')) archivos.add(ruta)
      }
    }
    await Promise.all([...archivos].map((u) => traer(cache, u)))
    await cache.put(PAGINA, respuesta)
    // Lo de despliegues anteriores ya no lo pide nadie.
    for (const pedido of await cache.keys()) {
      const ruta = new URL(pedido.url).pathname
      if (ruta !== PAGINA && !archivos.has(ruta)) await cache.delete(pedido)
    }
  } catch {
    // Sin red no se refresca: queda la copia anterior.
  }
}

/** Un archivo estático: de la caché si ya está (no cambia nunca), si no, de la red. */
async function traer(cache, url) {
  const guardado = await cache.match(url)
  if (guardado) return guardado
  try {
    const r = await fetch(url)
    if (r.ok) await cache.put(url, r.clone())
    return r.ok ? r : null
  } catch {
    return null
  }
}

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request
  if (pedido.method !== 'GET') return
  const url = new URL(pedido.url)
  if (url.origin !== self.location.origin) return

  if (pedido.mode === 'navigate') {
    evento.respondWith(
      fetch(pedido).catch(async () => (await caches.match(PAGINA)) ?? Response.error())
    )
    return
  }

  // Solo para pintar `/sin-conexion` sin red; con red, lo de siempre.
  if (url.pathname.startsWith('/_next/static/')) {
    evento.respondWith(
      fetch(pedido).catch(
        async () => (await caches.match(url.pathname, { ignoreSearch: true })) ?? Response.error()
      )
    )
  }
})
