import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { contarPendientes } from '@/lib/datos/solicitudes'
import Cabecera from '@/app/componentes/cabecera'
import BotonSalir from '@/app/componentes/boton-salir'
import Opciones, { type Fila } from './opciones'
import {
  IconoArchivo,
  IconoCambiar,
  IconoFavorito,
  IconoHistorial,
  IconoMezcla,
  IconoMiembros,
  IconoPerfil,
  IconoSugerencias,
  IconoUsuarios,
  IconoLista,
  IconoGasto,
} from '@/app/componentes/iconos'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Más') }

/**
 * Lo que no entra en la barra de abajo, por rol y capacidades (Fase 3,
 * 2026-12-18).
 *
 * Ya no hay ramas por nivel: el nivel se retiró de la presentación y cada fila
 * se decide con la matriz de `puede`. El director ve Miembros, Historial,
 * Sugerencias, Cantos archivados, Tus favoritas, Mi perfil, Herramientas y
 * Cuentas y coros si le corresponde; el miembro (que llega acá por URL, no por
 * la barra) ve lo suyo; el admin sin coro ve Mi perfil y Salir. El tema se
 * cambia en Perfil, no acá.
 */
export default async function MasPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const s = sesion.sujeto
  const conCoro = !!sesion.coroActivo

  const perfil: Fila = { href: '/mi-perfil', texto: 'Mi perfil', icono: <IconoPerfil /> }
  const favoritas: Fila = { href: '/favoritas', texto: 'Tus favoritas', icono: <IconoFavorito /> }
  const tusCoros: Fila = { href: '/coros', texto: 'Tus coros', icono: <IconoCambiar /> }
  const miembros: Fila = { href: '/coro/miembros', texto: 'Miembros', icono: <IconoMiembros /> }
  const historial: Fila = { href: '/historial', texto: 'Historial', icono: <IconoHistorial /> }
  const sugerencias: Fila = {
    href: '/sugerencias',
    texto: 'Sugerencias',
    icono: <IconoSugerencias />,
  }
  const archivados: Fila = {
    href: '/repertorio/archivados',
    texto: 'Cantos archivados',
    icono: <IconoArchivo />,
  }
  const herramientas: Fila = { href: '/herramientas', texto: 'Herramientas', icono: <IconoMezcla /> }
  const cuentas: Fila = {
    href: '/admin/perfiles',
    texto: 'Cuentas y coros',
    icono: <IconoUsuarios />,
  }

  // Las solicitudes del bot (2026-12-20), con cuántas esperan: solo el admin.
  const solicitudes: Fila[] = []
  if (puede(s, 'resolver_solicitud')) {
    const n = await contarPendientes()
    solicitudes.push({
      href: '/admin/solicitudes',
      texto: 'Solicitudes',
      icono: <IconoLista />,
      detalle: n === 0 ? undefined : n === 1 ? '1 esperando' : `${n} esperando`,
    })
  }

  // El gasto de IA y sus topes (2026-12-25): solo el admin. Va junto a las
  // solicitudes, que son la otra herramienta de la instalación.
  if (puede(s, 'administrar_ia')) {
    solicitudes.push({ href: '/admin/ia', texto: 'Gasto de IA', icono: <IconoGasto /> })
  }

  // Sin coro no hay superficie de coro: el admin suelto ve Mi perfil (su casa
  // —Cuentas y coros— ya vive en la barra); un usuario sin coro ve lo mismo.
  if (!conCoro) {
    return (
      <Marco sesion={sesion}>
        <Opciones
          filas={[...solicitudes, perfil]}
          salir={<BotonSalir />}
          arriba={<Correo email={sesion.email} />}
        />
      </Marco>
    )
  }

  // El miembro ya no llega acá por la barra (Mi misa · Buscar · Perfil), pero
  // la URL sigue siendo válida: lo cotidiano, sin la profundidad del director.
  if (s.rolLocal === 'miembro') {
    const filas: Fila[] = [
      ...(puede(s, 'ver_repertorio') ? [favoritas, herramientas] : []),
      perfil,
      ...(sesion.coros.length > 1 ? [tusCoros] : []),
      ...(puede(s, 'aprobar_perfil') ? [cuentas] : []),
      ...solicitudes,
    ]
    return (
      <Marco sesion={sesion}>
        <Opciones filas={filas} salir={<BotonSalir />} arriba={<Correo email={sesion.email} />} />
      </Marco>
    )
  }

  // Director (o admin que dirige): todo lo que su rol permite, en una lista.
  const filas: Fila[] = [
    ...(puede(s, 'ver_ficha_del_coro') ? [miembros] : []),
    historial,
    ...(puede(s, 'ver_sugerencias') ? [sugerencias] : []),
    ...(puede(s, 'archivar_canto') ? [archivados] : []),
    ...(sesion.coros.length > 1 ? [tusCoros] : []),
    ...(puede(s, 'ver_repertorio') ? [favoritas] : []),
    perfil,
    herramientas,
    ...(puede(s, 'aprobar_perfil') ? [cuentas] : []),
    ...solicitudes,
  ]

  return (
    <Marco sesion={sesion}>
      <Opciones filas={filas} salir={<BotonSalir />} arriba={<Correo email={sesion.email} />} />
    </Marco>
  )
}

/** Cabecera y columna comunes. */
function Marco({
  sesion,
  children,
}: {
  sesion: NonNullable<Awaited<ReturnType<typeof obtenerSesion>>>
  children: ReactNode
}) {
  return (
    <>
      <Cabecera sesion={sesion} buscador={false} />
      <main className="mx-auto w-full max-w-2xl px-5 pt-3 pb-10">{children}</main>
    </>
  )
}

function Correo({ email }: { email: string }) {
  return <p className="mt-1 text-sm text-texto-tenue">
      <span data-privado>{email}</span>
    </p>
}
