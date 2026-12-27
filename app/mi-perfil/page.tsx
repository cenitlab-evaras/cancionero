import Link from 'next/link'
import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { preferenciasDelPerfil } from '@/lib/datos/repertorio'
import { COOKIE_TEMA, esTema, type Tema } from '@/lib/motores/tema'
import CabeceraEscenario from '@/app/componentes/cabecera-escenario'
import BotonSalir from '@/app/componentes/boton-salir'
import {
  IconoAdmin,
  IconoCambiar,
  IconoComentario,
  IconoCoro,
  IconoFavorito,
  IconoLista,
  IconoHistorial,
  IconoMisas,
  IconoMezcla,
  IconoPerfil,
  IconoRepertorio,
  IconoSeguir,
  IconoSugerencias,
} from '@/app/componentes/iconos'
import FilaTema from './fila-tema'
import InterruptorAcordes from './interruptor-acordes'
import InterruptorLecturas from './interruptor-lecturas'
import TamanoLetra from './tamano-letra'
import GestosRepertorio from './gestos-repertorio'
import { gestosEfectivos, opcionesDeGesto } from '@/lib/motores/gestos-repertorio'
import { permisosDeGesto } from '@/lib/permisos-gesto'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Perfil') }

/**
 * «Perfil» — la tercera pestaña del miembro (dirección Escenario, 2026-12-16).
 *
 * Filas y filetes, sin tarjetas: cuenta y coro, ajustes de lectura (tema,
 * tamaño de letra, acordes, lecturas), «Tu actividad» (historial, sugerencias),
 * «Tu cuenta» y, si es director, «Dirección». Ya no se muestran el selector de
 * nivel ni «Cantar / Cantar + instrumento»: la preferencia de acordes es una
 * sola y la comparte la lectura. La edición de la ficha vive en
 * `/mi-perfil/ficha`, para que esta pantalla quede corta.
 */
export default async function PerfilPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const [prefs, cookiesStore] = await Promise.all([preferenciasDelPerfil(), cookies()])
  const temaCrudo = cookiesStore.get(COOKIE_TEMA)?.value
  const tema: Tema = esTema(temaCrudo) ? temaCrudo : 'oscuro'

  const coro = sesion.coroActivo
  const esMiembro = coro?.rolLocal === 'miembro'
  const esDirector = coro?.rolLocal === 'director'
  const puedeGuardar = puede(sesion.sujeto, 'guardar_preferencia_propia')
  const puedeEditarFicha = !!coro && puede(sesion.sujeto, 'editar_ficha_propia')
  const nombre = sesion.nombre?.trim() || sesion.email
  const inicial = nombre.slice(0, 1).toUpperCase()
  // En Escenario los niveles no se muestran al miembro: «Tu actividad» se
  // ofrece con coro y sin portón visible (Historial y Sugerencias dejan pasar
  // al miembro sin preguntar el nivel; el director conserva su portón).
  const verHistorial = !!coro
  const verSugerencias = !!coro && puede(sesion.sujeto, 'ver_sugerencias')
  // Gestos del repertorio (2026-12-27): solo con coro, que es donde hay lista.
  const verGestos = !!coro && puedeGuardar && puede(sesion.sujeto, 'ver_repertorio')
  const permisosGesto = permisosDeGesto(sesion.sujeto)

  const contenidoIdentidad = (
    <>
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-acento text-[21px] font-extrabold text-sobre-acento">
        {inicial}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[18px] leading-tight font-bold text-texto">
          {sesion.nombre?.trim() ? nombre : <span data-privado>{nombre}</span>}
        </span>
        <span className="block truncate text-[13px] text-texto-tenue">
          {coro?.nombre ?? 'Sin coro'}
        </span>
      </span>
      {puedeEditarFicha && (
        <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
      )}
    </>
  )

  return (
    <>
      <CabeceraEscenario sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-3 pb-10">
        <h1 className="titulo-pantalla">Perfil</h1>

        {puedeEditarFicha ? (
          <Link
            href="/mi-perfil/ficha"
            className="tactil mt-4 flex w-full items-center gap-4 border-y border-borde py-3.5 text-left"
          >
            {contenidoIdentidad}
          </Link>
        ) : (
          <div className="mt-4 flex items-center gap-4 border-y border-borde py-3.5">
            {contenidoIdentidad}
          </div>
        )}

        <Seccion>Lectura</Seccion>
        <div className="mt-1 divide-y divide-borde border-b border-borde">
          <FilaTema temaInicial={tema} />
          {puedeGuardar && (
            <TamanoLetra
              tamanoLetra={prefs.tamanoLetra}
              latina={prefs.herramientas.includes('notacion_latina')}
            />
          )}
          {puedeGuardar && <InterruptorAcordes mostrarAcordes={prefs.mostrarAcordes} />}
          {esMiembro && puedeGuardar && (
            <InterruptorLecturas prendido={prefs.mostrarLecturas} />
          )}
        </div>

        {verGestos && (
          <>
            <Seccion>Gestos del repertorio</Seccion>
            <p className="mt-1 text-[13px] text-texto-tenue">
              Qué hace deslizar una canción de la lista. Mantenerla presionada la marca o desmarca como
              favorita.
            </p>
            <div className="mt-1 divide-y divide-borde border-b border-borde">
              <GestosRepertorio
                opciones={opcionesDeGesto(permisosGesto)}
                actuales={gestosEfectivos(
                  { derecha: prefs.gestoDerecha, izquierda: prefs.gestoIzquierda },
                  permisosGesto
                )}
              />
            </div>
          </>
        )}

        {/* «Tu actividad» sale siempre: «Lo que has enviado» (comentarios,
            2026-12-22) es de toda persona aprobada, tenga o no coro. */}
        <Seccion>Tu actividad</Seccion>
        <div className="mt-1 divide-y divide-borde border-b border-borde">
          {verHistorial && (
            <FilaEnlace href="/historial" icono={<IconoHistorial />} texto="Historial" />
          )}
          {verSugerencias && (
            <FilaEnlace
              href="/sugerencias"
              icono={<IconoSugerencias />}
              texto="Sugerencias"
            />
          )}
          <FilaEnlace
            href="/feedback"
            icono={<IconoComentario />}
            texto="Lo que has enviado"
          />
        </div>

        {esDirector && (
          <>
            <Seccion>Dirección</Seccion>
            <div className="mt-1 divide-y divide-borde border-b border-borde">
              <FilaEnlace href="/misas" icono={<IconoMisas />} texto="Celebraciones" />
              <FilaEnlace
                href="/repertorio"
                icono={<IconoRepertorio />}
                texto="Todas las canciones"
              />
              <FilaEnlace href="/coro/miembros" icono={<IconoCoro />} texto="Miembros" />
              <FilaEnlace href="/herramientas" icono={<IconoMezcla />} texto="Herramientas" />
            </div>
          </>
        )}

        <Seccion>Tu cuenta</Seccion>
        <div className="mt-1 divide-y divide-borde border-b border-borde">
          {coro && puede(sesion.sujeto, 'ver_repertorio') && (
            <FilaEnlace href="/favoritas" icono={<IconoFavorito />} texto="Tus favoritas" />
          )}
          {coro && puede(sesion.sujeto, 'armar_cancionero') && (
            <FilaEnlace href="/cancioneros" icono={<IconoLista />} texto="Mis cancioneros" />
          )}
          {puedeEditarFicha && (
            <FilaEnlace href="/mi-perfil/ficha" icono={<IconoPerfil />} texto="Mi ficha" />
          )}
          {esMiembro && coro && puede(sesion.sujeto, 'ver_repertorio') && (
            <FilaEnlace href="/herramientas" icono={<IconoMezcla />} texto="Herramientas" />
          )}
          {coro && sesion.coros.length > 1 && (
            <FilaEnlace href="/coros" icono={<IconoCambiar />} texto="Cambiar de coro" />
          )}
          {sesion.sujeto.rol === 'admin' && puede(sesion.sujeto, 'aprobar_perfil') && (
            <FilaEnlace
              href="/admin/perfiles"
              icono={<IconoAdmin />}
              texto="Cuentas y coros"
            />
          )}
        </div>

        <BotonSalir
          texto="Cerrar sesión"
          className="mt-4 min-h-11 rounded-2xl border border-borde-fuerte px-4 py-3.5 text-[14.5px] font-semibold text-peligro transition-colors hover:bg-superficie"
        />
      </main>
    </>
  )
}

function Seccion({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-5 text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">
      {children}
    </h2>
  )
}

function FilaEnlace({
  href,
  icono,
  texto,
}: {
  href: string
  icono: ReactNode
  texto: string
}) {
  return (
    <Link href={href} className="tactil flex min-h-11 w-full items-center gap-3 py-3 text-left">
      <span className="shrink-0 text-texto-tenue">{icono}</span>
      <span className="flex-1 text-[15px] font-semibold text-texto">{texto}</span>
      <IconoSeguir tamano={16} className="shrink-0 text-texto-tenue" />
    </Link>
  )
}
