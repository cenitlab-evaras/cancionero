import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { miembrosParaCompartir, obtenerCancionero } from '@/lib/datos/cancioneros'
import { tonalidadDeLaFila } from '@/lib/motores/tono-en-la-misa'
import Cabecera from '@/app/componentes/cabecera'
import { EnlaceIcono, clasesBotonIcono } from '@/app/componentes/boton-icono'
import { IconoEditar, IconoSeguir, IconoVolver } from '@/app/componentes/iconos'
import Compartir, { DejarDeCompartir } from './compartir'
import GuardarCancioneroSinConexion from '@/app/componentes/sin-conexion/guardar-cancionero'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Cancionero') }

/**
 * Un cancionero: el programa (cantos en orden, con rótulo y tono) y, si es
 * mío, el panel «Compartir». Quien lo recibe solo lo lee.
 */
export default async function CancioneroPage({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const { id } = await params
  const cancionero = await obtenerCancionero(id, sesion.usuarioId)

  if (!cancionero) {
    return (
      <>
        <Cabecera sesion={sesion} />
        <main className="mx-auto w-full max-w-2xl px-5 py-10">
          <h1 className="text-lg font-bold text-peligro">No tienes acceso a este cancionero</h1>
          <p className="mt-2 max-w-prose text-texto-tenue">Ya no está compartido contigo, o ya no existe.</p>
          <Link href="/cancioneros" className={clasesBotonIcono('borde', 'mt-6 px-4')}>
            Volver a los cancioneros
          </Link>
        </main>
      </>
    )
  }

  const esMio = cancionero.perfilId === sesion.usuarioId
  const puedeModerar =
    !esMio &&
    cancionero.compartidoCoro &&
    cancionero.coroId === sesion.coroActivo?.id &&
    puede(sesion.sujeto, 'moderar_cancionero')
  const miembros = esMio ? await miembrosParaCompartir(cancionero.id) : []
  const primero = cancionero.cantos[0]

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-10">
        <div className="-ml-3 flex items-center justify-between pt-2">
          <EnlaceIcono href="/cancioneros" etiqueta="Volver a los cancioneros">
            <IconoVolver />
          </EnlaceIcono>
          {esMio && (
            <Link
              href={`/cancioneros/${cancionero.id}/editar`}
              className={clasesBotonIcono('borde', 'px-3 text-sm font-semibold')}
            >
              <IconoEditar tamano={16} />
              Editar
            </Link>
          )}
        </div>
        <h1 className="titulo-pantalla mt-1 leading-tight text-balance break-words">{cancionero.titulo}</h1>
        <p className="mt-1 text-sm text-texto-tenue">
          {[
            cancionero.cantos.length === 1 ? '1 canto' : `${cancionero.cantos.length} cantos`,
            cancionero.dueno ? `armado por ${cancionero.dueno}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {/* Se guarda solo al abrirlo, para leerlo sin señal (dueño o compartido con cuenta). */}
        <GuardarCancioneroSinConexion
          cancioneroId={cancionero.id}
          version={[cancionero.titulo, ...cancionero.cantos.map((c) => `${c.id}:${c.orden}:${c.transposicion}:${c.rotulo}`)].join('|')}
        />

        {primero && (
          <Link
            href={`/cancioneros/${cancionero.id}/${primero.id}`}
            className="tactil mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-acento px-4 text-sm font-bold text-sobre-acento transition-colors hover:brightness-110"
          >
            Empezar a leer
            <IconoSeguir tamano={16} />
          </Link>
        )}

        {cancionero.cantos.length === 0 ? (
          <p className="mt-6 max-w-prose text-sm text-texto-tenue">
            Este cancionero todavía no tiene cantos.
            {esMio && (
              <>
                {' '}
                <Link href={`/cancioneros/${cancionero.id}/editar`} className="text-acento underline underline-offset-2">
                  Agrega el primero
                </Link>
                .
              </>
            )}
          </p>
        ) : (
          <ol className="mt-5 border-t border-borde">
            {cancionero.cantos.map((c, i) => {
              const tono = tonalidadDeLaFila(c.tonalidadOriginal, c.transposicion)
              return (
                <li key={c.id}>
                  <Link
                    href={`/cancioneros/${cancionero.id}/${c.id}`}
                    className="tactil flex min-h-[54px] w-full items-center gap-3 border-b border-borde py-2 text-left"
                  >
                    <span className="w-6 shrink-0 text-sm font-bold text-texto-tenue tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      {c.rotulo && <span className="block truncate text-[12px] text-texto-tenue">{c.rotulo}</span>}
                      <span className="block truncate text-[16px] font-semibold text-texto">{c.titulo}</span>
                      {c.archivado && <span className="block text-[12px] text-texto-tenue">archivado</span>}
                    </span>
                    {tono && <span className="shrink-0 font-cifrado text-sm text-acorde">{tono}</span>}
                    <IconoSeguir tamano={16} className="shrink-0 text-texto-tenue" />
                  </Link>
                </li>
              )
            })}
          </ol>
        )}

        {esMio && (
          <Compartir
            cancioneroId={cancionero.id}
            compartidoCoro={cancionero.compartidoCoro}
            token={cancionero.tokenPublico}
            miembros={miembros}
            elegidos={cancionero.compartidoCon.map((c) => c.perfilId)}
          />
        )}

        {puedeModerar && <DejarDeCompartir cancioneroId={cancionero.id} />}
      </main>
    </>
  )
}
