import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { hashToken } from '@/lib/invitacion/token'
import { tituloDe } from '@/lib/marca'
import FormularioUnirse from './formulario'

export const metadata = { title: tituloDe('Unirte al coro') }

/**
 * Donde abre el QR de invitación personal (2026-12-24). Se ve sin sesión: la
 * RPC solo devuelve el nombre del coro y el de la persona, y solo si el QR
 * sirve.
 */
export default async function UnirsePage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string | string[] }>
}) {
  const { c } = await searchParams
  const token = typeof c === 'string' && /^[0-9a-f]{64}$/.test(c.trim()) ? c.trim() : ''

  let qr: { coro_nombre: string; nombre: string } | null = null
  if (token) {
    const supabase = await createClient()
    const { data } = await supabase.rpc('invitacion_qr_publica', { p_hash: hashToken(token) })
    qr = (data as { coro_nombre: string; nombre: string }[] | null)?.[0] ?? null
  }

  if (!qr) {
    return (
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
        <h1 className="titulo-libro text-[2.25rem] leading-tight">Este QR no sirve</h1>
        <p className="mt-4 text-base leading-relaxed text-texto-tenue">
          Puede que ya se haya usado, que el director lo haya anulado o que haya vencido. Pídele uno
          nuevo al director de tu coro.
        </p>
      </main>
    )
  }

  const sesion = await obtenerSesion()

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
      <p className="text-sm text-texto-tenue">Hola, {qr.nombre}. Te invitaron a</p>
      <h1 className="titulo-libro mt-1 text-[2.25rem] leading-tight text-balance">{qr.coro_nombre}</h1>
      <p className="mt-3 text-base leading-relaxed text-texto-tenue">
        {sesion
          ? `Vas a entrar como ${sesion.email}.`
          : 'Crea tu cuenta con tu correo y una contraseña. Con eso entras desde cualquier teléfono.'}
      </p>
      <FormularioUnirse token={token} conSesion={!!sesion} />
    </main>
  )
}
