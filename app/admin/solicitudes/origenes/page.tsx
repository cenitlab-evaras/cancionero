import { redirect } from 'next/navigation'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { origenes } from '@/lib/datos/solicitudes'
import { enlaceWhatsApp } from '@/lib/motores/bot-enlace'
import Cabecera from '@/app/componentes/cabecera'
import TituloSeccion from '@/app/componentes/titulo-seccion'
import { EnlaceIcono } from '@/app/componentes/boton-icono'
import { IconoVolver } from '@/app/componentes/iconos'
import { SinAcceso } from '../piezas'
import FormularioOrigen from './formulario-origen'
import FilaOrigen from './fila-origen'
import { tituloDe } from '@/lib/marca'

export const metadata = { title: tituloDe('Orígenes del QR') }

/**
 * Orígenes del QR — spec 2026-12-20-qr-bot-solicitudes §5.
 * Un QR = un origen. El número del bot (`WHATSAPP_NUMERO_BOT`) es de servidor:
 * el enlace se arma acá y al navegador solo llega el texto ya armado.
 */
export default async function OrigenesPage() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/entrar')
  if (!sesion.sujeto.aprobado) redirect('/esperando-aprobacion')
  if (!puede(sesion.sujeto, 'resolver_solicitud')) return <SinAcceso sesion={sesion} />

  const lista = await origenes()
  const numero = process.env.WHATSAPP_NUMERO_BOT?.trim() || null

  return (
    <>
      <Cabecera sesion={sesion} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-2 pb-10">
        <div className="-ml-3 pt-2">
          <EnlaceIcono href="/admin/solicitudes" etiqueta="Volver a Solicitudes">
            <IconoVolver />
          </EnlaceIcono>
        </div>

        <h1 className="titulo-pantalla mt-1 leading-tight">Orígenes del QR</h1>
        <p className="mt-2 max-w-prose text-sm text-texto-tenue">
          Cada QR lleva un código: así sabes de dónde llegó cada persona que escribe al WhatsApp.
        </p>

        {!numero && (
          <p role="status" className="mt-4 max-w-prose rounded-lg border border-acento/60 px-3 py-2 text-sm text-texto">
            Falta configurar el número del bot. Mientras tanto no se pueden descargar QR ni copiar enlaces.
          </p>
        )}

        <section aria-labelledby="nuevo-titulo" className="mt-8">
          <TituloSeccion id="nuevo-titulo">Nuevo origen</TituloSeccion>
          <FormularioOrigen />
        </section>

        <section aria-labelledby="lista-titulo" className="mt-8">
          <TituloSeccion id="lista-titulo" detalle={String(lista.length)}>
            Orígenes
          </TituloSeccion>
          {lista.length === 0 ? (
            <p className="mt-3 max-w-prose text-sm text-texto-tenue">Todavía no has creado ningún origen.</p>
          ) : (
            <ul className="mt-3 border-t border-borde">
              {lista.map((o) => (
                <FilaOrigen
                  key={o.id}
                  id={o.id}
                  codigo={o.codigo}
                  nombre={o.nombre}
                  activo={o.activo}
                  conversaciones={o.conversaciones}
                  enlace={numero ? enlaceWhatsApp(numero, o.codigo) : null}
                />
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  )
}
