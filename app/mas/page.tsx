import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import Cabecera from '@/app/componentes/cabecera'
import BotonSalir from '@/app/componentes/boton-salir'
import Opciones, { type Fila } from './opciones'
import BotonModo from './boton-modo'
import InterruptorLecturas from './interruptor-lecturas'
import SelectorTema from '@/app/componentes/selector-tema'
import { COOKIE_TEMA, esTema } from '@/app/componentes/tema'
import { preferenciasDelPerfil } from '@/lib/datos/repertorio'
import {
  IconoArchivo,
  IconoCambiar,
  IconoHistorial,
  IconoMezcla,
  IconoMiembros,
  IconoPerfil,
  IconoSugerencias,
  IconoUsuarios,
} from '@/app/componentes/iconos'

export const metadata = { title: 'Más · Cantoral' }

/**
 * Lo que no entra en los cuatro destinos de la barra (rediseño 2026-10-17).
 * Desde el 2026-11-20 es una sola lista: el dueño lo pidió «mucho más simple»
 * y se fueron los grupos, las descripciones y la lupa. Solo aparece lo que la
 * matriz deja usar a esta persona.
 */
export default async function MasPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const s = sesion.sujeto
  const hayCoro = !!sesion.coroActivo

  // En simple, «Más» es la salida y la cuenta, nada más: las herramientas del
  // director no se promocionan a quien solo lee e inscribe (2026-11-25).
  if (sesion.modo === 'simple') {
    const filasSimples: Fila[] = []
    if (hayCoro && puede(s, 'editar_ficha_propia')) {
      filasSimples.push({ href: '/mi-perfil', texto: 'Mi perfil', icono: <IconoPerfil /> })
    }
    if (sesion.coros.length > 1) {
      filasSimples.push({ href: '/coros', texto: 'Mis coros', icono: <IconoCambiar /> })
    }

    const prefs = await preferenciasDelPerfil()
    // El tema vive en la cookie y lo pinta el layout; acá solo se lee para que
    // el selector arranque en el que está puesto de verdad.
    const temaCrudo = (await cookies()).get(COOKIE_TEMA)?.value
    const tema = esTema(temaCrudo) ? temaCrudo : 'oscuro'

    return (
      <>
        <Cabecera sesion={sesion} buscador={false} />

        <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
          <Opciones
            filas={filasSimples}
            salir={<BotonSalir />}
            arriba={<p className="mt-1 text-sm text-texto-tenue">{sesion.email}</p>}
            acciones={
              <>
                <SelectorTema actual={tema} />
                <InterruptorLecturas prendido={prefs.mostrarLecturas} />
                <BotonModo modo="normal" texto="Volver a Normal" />
              </>
            }
          />
        </main>
      </>
    )
  }

  const filas: Fila[] = []

  if (hayCoro && puede(s, 'ver_ficha_del_coro')) {
    filas.push({ href: '/coro/miembros', texto: 'Miembros', icono: <IconoMiembros /> })
  }
  if (hayCoro) {
    filas.push({ href: '/historial', texto: 'Historial', icono: <IconoHistorial /> })
    if (puede(s, 'ver_sugerencias')) {
      filas.push({ href: '/sugerencias', texto: 'Sugerencias', icono: <IconoSugerencias /> })
    }
  }
  filas.push({ href: '/herramientas', texto: 'Herramientas', icono: <IconoMezcla /> })
  if (hayCoro && puede(s, 'archivar_canto')) {
    filas.push({ href: '/repertorio/archivados', texto: 'Cantos archivados', icono: <IconoArchivo /> })
  }
  if (puede(s, 'aprobar_perfil')) {
    filas.push({ href: '/admin/perfiles', texto: 'Usuarios', icono: <IconoUsuarios /> })
  }
  if (hayCoro && puede(s, 'editar_ficha_propia')) {
    filas.push({ href: '/mi-perfil', texto: 'Mi perfil', icono: <IconoPerfil /> })
  }
  if (sesion.coros.length > 1) {
    filas.push({ href: '/coros', texto: 'Cambiar de coro', icono: <IconoCambiar /> })
  }

  return (
    <>
      <Cabecera sesion={sesion} buscador={false} />

      <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
        {/* La vuelta a simple es para el miembro que la apagó: reversible en
            las dos direcciones (2026-11-25). */}
        <Opciones
          filas={filas}
          salir={<BotonSalir />}
          arriba={<p className="mt-1 text-sm text-texto-tenue">{sesion.email}</p>}
          acciones={
            s.rol !== 'admin' && s.rolLocal === 'miembro' ? (
              <BotonModo modo="simple" texto="Modo simple" />
            ) : undefined
          }
        />
      </main>
    </>
  )
}
