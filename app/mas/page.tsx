import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import Cabecera from '@/app/componentes/cabecera'
import BotonSalir from '@/app/componentes/boton-salir'
import Opciones, { type Fila, type Seccion } from './opciones'
import BotonNivel from './boton-nivel'
import InterruptorLecturas from './interruptor-lecturas'
import SelectorTema from '@/app/componentes/selector-tema'
import { COOKIE_TEMA, esTema } from '@/app/componentes/tema'
import { preferenciasDelPerfil } from '@/lib/datos/repertorio'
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
 * Lo que no entra en los cuatro destinos de la barra (rediseño 2026-10-17).
 * En Fácil sigue siendo una lista corta; en Media y Alta vuelve a agruparse por
 * tarea —El coro · Tu cuenta · Administración— porque la lista creció y una
 * columna plana no decía qué era de quién (2026-12-02). Solo aparece lo que la
 * matriz deja usar a esta persona.
 */
export default async function MasPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const s = sesion.sujeto
  const hayCoro = !!sesion.coroActivo

  // En Fácil, «Más» es la salida y la cuenta, nada más: las herramientas del
  // director no se promocionan a quien solo lee e inscribe (2026-11-25).
  if (sesion.nivel === 'facil') {
    const filasSimples: Fila[] = []
    if (hayCoro && puede(s, 'ver_repertorio')) {
      filasSimples.push({ href: '/favoritas', texto: 'Tus favoritas', icono: <IconoFavorito /> })
    }
    if (hayCoro && puede(s, 'editar_ficha_propia')) {
      filasSimples.push({ href: '/mi-perfil', texto: 'Mi perfil', icono: <IconoPerfil /> })
    }
    if (sesion.coros.length > 1) {
      filasSimples.push({ href: '/coros', texto: 'Tus coros', icono: <IconoCambiar /> })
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
                <BotonNivel nivel="alta" texto="Volver a Normal" />
              </>
            }
          />
        </main>
      </>
    )
  }

  const elCoro: Fila[] = []
  if (hayCoro && puede(s, 'ver_ficha_del_coro')) {
    elCoro.push({ href: '/coro/miembros', texto: 'Miembros', icono: <IconoMiembros /> })
  }
  if (hayCoro) {
    elCoro.push({ href: '/historial', texto: 'Historial', icono: <IconoHistorial /> })
    if (puede(s, 'ver_sugerencias')) {
      elCoro.push({ href: '/sugerencias', texto: 'Sugerencias', icono: <IconoSugerencias /> })
    }
    if (puede(s, 'archivar_canto')) {
      elCoro.push({
        href: '/repertorio/archivados',
        texto: 'Cantos archivados',
        icono: <IconoArchivo />,
      })
    }
  }
  if (sesion.coros.length > 1) {
    elCoro.push({ href: '/coros', texto: 'Tus coros', icono: <IconoCambiar /> })
  }

  const tuCuenta: Fila[] = []
  if (hayCoro && puede(s, 'ver_repertorio')) {
    tuCuenta.push({ href: '/favoritas', texto: 'Tus favoritas', icono: <IconoFavorito /> })
  }
  if (hayCoro && puede(s, 'editar_ficha_propia')) {
    tuCuenta.push({ href: '/mi-perfil', texto: 'Mi perfil', icono: <IconoPerfil /> })
  }
  tuCuenta.push({ href: '/herramientas', texto: 'Herramientas', icono: <IconoMezcla /> })

  const administracion: Fila[] = []
  if (puede(s, 'aprobar_perfil')) {
    administracion.push({
      href: '/admin/perfiles',
      texto: 'Cuentas y coros',
      icono: <IconoUsuarios />,
    })
  }

  const secciones: Seccion[] = [
    { titulo: 'El coro', filas: elCoro },
    { titulo: 'Tu cuenta', filas: tuCuenta },
    { titulo: 'Administración', filas: administracion },
  ]

  return (
    <>
      <Cabecera sesion={sesion} buscador={false} />

      <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-10">
        {/* La vuelta a Fácil es para el miembro que la apagó: reversible en
            las dos direcciones (2026-11-25). */}
        <Opciones
          secciones={secciones}
          salir={<BotonSalir />}
          arriba={<p className="mt-1 text-sm text-texto-tenue">{sesion.email}</p>}
          acciones={
            s.rol !== 'admin' && s.rolLocal === 'miembro' ? (
              <BotonNivel nivel="facil" texto="Modo simple" />
            ) : undefined
          }
        />
      </main>
    </>
  )
}
