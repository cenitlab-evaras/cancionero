import type { NextConfig } from "next";

// Proxy de Supabase para probar desde el teléfono en desarrollo: el teléfono
// solo habla con el puerto de Next y este reenvía /supabase/* al Supabase local.
// Sin esta variable (producción) no se registra ninguna rewrite.
const supabaseDevProxy = process.env.SUPABASE_DEV_PROXY_TARGET;

// Next bloquea los recursos de desarrollo si se entra con un host distinto de
// localhost (el HMR no conecta y la página no hidrata). Para probar desde el
// teléfono por la IP de la Mac hay que declararla acá. Solo desarrollo.
const allowedDevOrigins = process.env.DEV_ALLOWED_ORIGINS?.split(',')
  .map((origen) => origen.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  // Empaqueta el servidor y sólo las dependencias que realmente usa, en
  // `.next/standalone`. Es lo que hace que la imagen Docker no cargue con
  // todo `node_modules` encima. No afecta a `next dev` ni al deploy en Vercel.
  output: "standalone",

  // No anunciar el framework en cada respuesta (apertura pública, 2026-12-25).
  poweredByHeader: false,

  // Los comentarios llevan una captura de hasta 1 MB (más lo que suma el
  // multipart): el tope por defecto de las server actions es 1 MB.
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },

  ...(allowedDevOrigins?.length ? { allowedDevOrigins } : {}),

  // El service worker del respaldo sin señal (piloto, 2026-12-22): que el
  // navegador nunca lo tome de su caché, para que un despliegue lo actualice.
  async headers() {
    return [
      // Cabeceras de seguridad para todo el sitio (apertura pública, 2026-12-25).
      // Sin CSP de scripts todavía: Next inyecta scripts en línea y una política
      // mal puesta deja la app en blanco. Solo `frame-ancestors`, que no toca
      // scripts y evita que otro sitio la incruste (clickjacking).
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },

  async rewrites() {
    if (!supabaseDevProxy) return [];
    return [
      {
        source: "/supabase/:path*",
        destination: `${supabaseDevProxy}/:path*`,
      },
    ];
  },
};

export default nextConfig;
