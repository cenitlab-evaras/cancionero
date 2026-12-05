import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import Cabecera from '@/app/componentes/cabecera'
import BotonSalir from '@/app/componentes/boton-salir'
import Opciones, { type Fila, type Seccion } from './opciones'
import SelectorTema from '@/app/componentes/selector-tema'
import { COOKIE_TEMA, esTema } from '@/app/componentes/tema'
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
} from '@/app/componentes/iconos'

export const metadata = { title: 'Más · Cantoral' }

/**
 * Lo que no entra en la barra de abajo, por nivel y por rol (2026-12-05).
 *
 * El nivel es presentación, no permiso: cada fila se decide con la matriz de
 * `puede` y el nivel solo elige cuánta profundidad se promociona. En Fácil y
 * Media es una lista plana; en Alta se agrupa por tarea —El coro, Tu cuenta y,
 * para el admin, Administración—. El admin que dirige conserva «Cuentas y
 * coros» en todos los niveles; el admin sin coro solo ve Mi perfil, porque su
 * casa ya está en la barra. El nivel se cambia en Mi perfil, no acá.
 */
export default async function MasPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const s = sesion.sujeto
  const nivel = sesion.nivel
  const conCoro = !!sesion.coroActivo

  // El tema vive en la cookie y lo pinta el layout; acá solo se lee para que
  // el selector arranque en el que está puesto de verdad.
  const temaCrudo = (await cookies()).get(COOKIE_TEMA)?.value
  const tema = esTema(temaCrudo) ? temaCrudo : 'oscuro'

  const perfil: Fila = { href: '/mi-perfil', texto: 'Mi perfil', icono: <IconoPerfil /> }
  const favoritas: Fila = { href: '/favoritas', texto: 'Tus favoritas', icono: <IconoFavorito /> }
  const tusCoros: Fila = { href: '/coros', texto: 'Tus coros', icono: <IconoCambiar /> }
  const miembros: Fila = { href: '/coro/miembros', texto: 'Miembros', icono: <IconoMiembros /> }
  const cuentas: Fila = {
    href: '/admin/perfiles',
    texto: 'Cuentas y coros',
    icono: <IconoUsuarios />,
  }

  const conFavoritas = puede(s, 'ver_repertorio') ? [favoritas] : []
  const conMiembros = puede(s, 'ver_ficha_del_coro') ? [miembros] : []
  const conTusCoros = sesion.coros.length > 1 ? [tusCoros] : []
  const conCuentas = puede(s, 'aprobar_perfil') ? [cuentas] : []

  // Sin coro no hay superficie de coro: el admin suelto ve Mi perfil y su casa
  // (Cuentas y coros) vive en la barra; un usuario sin coro ve lo mismo que
  // puede cargar de su cuenta.
  if (!conCoro) {
    return (
      <Marco sesion={sesion}>
        <Opciones
          filas={[perfil]}
          salir={<BotonSalir />}
          arriba={<Correo email={sesion.email} />}
          acciones={<SelectorTema actual={tema} />}
        />
      </Marco>
    )
  }

  // Alta: los grupos completos que el rol permite. Los guards de capacidad
  // dejan la lista justa para cada rol —el miembro no ve Miembros ni Archivados,
  // el director sí— sin ramas paralelas que se desincronicen.
  if (nivel === 'alta') {
    const elCoro: Fila[] = [
      ...conMiembros,
      { href: '/historial', texto: 'Historial', icono: <IconoHistorial /> },
      ...(puede(s, 'ver_sugerencias')
        ? [{ href: '/sugerencias', texto: 'Sugerencias', icono: <IconoSugerencias /> }]
        : []),
      ...(puede(s, 'archivar_canto')
        ? [{ href: '/repertorio/archivados', texto: 'Cantos archivados', icono: <IconoArchivo /> }]
        : []),
      ...conTusCoros,
    ]

    const tuCuenta: Fila[] = [
      ...conFavoritas,
      perfil,
      { href: '/herramientas', texto: 'Herramientas', icono: <IconoMezcla /> },
    ]

    const secciones: Seccion[] = [
      { titulo: 'El coro', filas: elCoro },
      { titulo: 'Tu cuenta', filas: tuCuenta },
      { titulo: 'Administración', filas: conCuentas },
    ]

    return (
      <Marco sesion={sesion}>
        <Opciones
          secciones={secciones}
          salir={<BotonSalir />}
          arriba={<Correo email={sesion.email} />}
          acciones={<SelectorTema actual={tema} />}
        />
      </Marco>
    )
  }

  // El admin que dirige usa la lista de director de su nivel, más Cuentas y
  // coros al final: su tarea de instalación no la esconde el nivel.
  const esAdmin = s.rol === 'admin'
  const comoDirector = esAdmin || s.rolLocal === 'director'

  let filas: Fila[]
  if (!comoDirector) {
    // Miembro en Fácil y Media: lo cotidiano, sin el coro profundo.
    filas = [...conFavoritas, perfil, ...conTusCoros]
  } else if (nivel === 'media') {
    filas = [...conMiembros, ...conFavoritas, perfil, ...conTusCoros]
    if (esAdmin) filas.push(cuentas)
  } else {
    filas = [perfil, ...conTusCoros]
    if (esAdmin) filas.push(cuentas)
  }

  return (
    <Marco sesion={sesion}>
      <Opciones
        filas={filas}
        salir={<BotonSalir />}
        arriba={<Correo email={sesion.email} />}
        acciones={<SelectorTema actual={tema} />}
      />
    </Marco>
  )
}

/** Cabecera y columna comunes a todas las variantes del menú. */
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
      <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">{children}</main>
    </>
  )
}

function Correo({ email }: { email: string }) {
  return <p className="mt-1 text-sm text-texto-tenue">{email}</p>
}
