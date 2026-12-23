import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { misFeedback } from '@/lib/datos/feedback'
import { cuandoFue } from '@/lib/motores/fecha'
import Cabecera from '@/app/componentes/cabecera'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoVolver } from '@/app/componentes/iconos'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Lo que has enviado') }

const TIPO = { falla: 'Algo falla', idea: 'Una idea' } as const

/**
 * «Lo que has enviado» — docs/superpowers/specs/2026-12-22-feedback-design.md
 * §Experiencia 5. Cierra el ciclo: cada uno ve sus comentarios y si ya se
 * revisaron (la RLS deja ver solo lo propio). Se llega desde el aviso de
 * «Enviado» y desde Mi perfil.
 */
export default async function FeedbackPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')

  const filas = await misFeedback()
  const ahora = new Date()

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-2 pb-10">
        <div className="-ml-3 pt-2">
          <EnlaceIcono href="/mi-perfil" etiqueta="Volver a Mi perfil" texto="Mi perfil">
            <IconoVolver />
          </EnlaceIcono>
        </div>

        <h1 className="titulo-pantalla mt-1 leading-tight">Lo que has enviado</h1>
        <p className="mt-2 max-w-prose text-sm text-texto-tenue">
          Te mostramos cuando el admin lo revisa.
        </p>

        {filas.length === 0 ? (
          <p className="mt-6 max-w-prose text-texto-tenue">
            Todavía no mandas comentarios. Los envías desde tu inicial, arriba a la derecha.
          </p>
        ) : (
          <ul className="mt-3">
            {filas.map((f) => (
              <li key={f.id} className="border-b border-borde py-3.5">
                <div className="flex items-center justify-between gap-3 text-[13px] text-texto-tenue">
                  <span className="min-w-0">
                    {[cuandoFue(f.creadoEn, ahora), f.tipo ? TIPO[f.tipo] : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <Estado revisado={f.estado === 'revisado'} />
                </div>
                <p className="mt-1.5 leading-relaxed break-words whitespace-pre-line">{f.texto}</p>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}

/** Recibido / Revisado: el punto acompaña a la palabra, nunca la reemplaza. */
function Estado({ revisado }: { revisado: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 font-bold text-texto">
      <span
        aria-hidden
        className={`size-2 rounded-full ${revisado ? 'bg-exito' : 'bg-texto-tenue'}`}
      />
      {revisado ? 'Revisado' : 'Recibido'}
    </span>
  )
}
