import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { miFicha } from '@/lib/datos/ficha'
import { hoyISO } from '@/lib/datos/historial'
import { edadEn } from '@/lib/motores/ficha'
import CabeceraEscenario from '@/app/componentes/cabecera-escenario'
import { IconoVolver } from '@/app/componentes/iconos'
import FormularioFicha from '../formulario'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Mi ficha') }

/**
 * «Mi ficha» — la edición de los datos propios, fuera de Perfil (dirección
 * Escenario, 2026-12-16): Perfil queda corto y esta pantalla se abre desde su
 * fila de identidad o desde «Mi ficha». La barra sigue marcando Perfil.
 */
export default async function MiFichaPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const coro = sesion.coroActivo
  const volver = (
    <Link
      href="/mi-perfil"
      className="tactil inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-acento"
    >
      <IconoVolver />
      Perfil
    </Link>
  )

  if (!coro) {
    return (
      <>
        <CabeceraEscenario sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-5 pt-3 pb-10">
          {volver}
          <h1 className="titulo-pantalla mt-2">Mi ficha</h1>
          <p className="mt-2 max-w-prose text-sm text-texto-tenue">
            Todavía no perteneces a ningún coro. Tu cuerda y cuándo puedes cantar se cargan por
            coro, porque pueden ser distintas en cada uno.
          </p>
        </main>
      </>
    )
  }

  // La matriz decide qué se ofrece; la RLS decide qué entra (§8.3).
  if (!puede(sesion.sujeto, 'editar_ficha_propia')) {
    return (
      <>
        <CabeceraEscenario sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-5 pt-3 pb-10">
          {volver}
          <h1 className="titulo-pantalla mt-2">Mi ficha</h1>
          <p className="mt-2 max-w-prose text-sm text-texto-tenue">
            Tu cuenta no puede cargar su ficha en este coro.
          </p>
        </main>
      </>
    )
  }

  const ficha = await miFicha(coro.id)
  // La edad se calcula al leer, contra el día del coro. No existe la columna.
  const edad = edadEn(ficha?.fechaNacimiento ?? null, hoyISO())

  return (
    <>
      <CabeceraEscenario sesion={sesion} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-3 pb-10">
        {volver}
        <h1 className="titulo-pantalla mt-2">Mi ficha</h1>
        <p className="mt-2 max-w-prose text-sm text-texto-tenue">
          Tus datos en {coro.nombre}. Los ve tu director para armar las voces y saber con quién
          cuenta. Nadie más del coro los ve.
          {edad !== null && (
            <>
              {' '}
              Hoy tienes <strong className="text-texto">{edad} años</strong>.
            </>
          )}
        </p>

        <FormularioFicha ficha={ficha} />
      </main>
    </>
  )
}
