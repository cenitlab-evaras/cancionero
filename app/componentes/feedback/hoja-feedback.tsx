'use client'

import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react'
import { enviarFeedback, type EstadoEnvio } from '@/app/feedback/acciones'
import {
  TOPE_TEXTO,
  mostrarContador,
  type Contexto,
  type TipoFeedback,
} from '@/lib/motores/feedback'
import { prepararImagen } from '@/lib/captura-pantalla'
import { tragarElClicQueSigue } from './disparador-feedback'
import {
  IconoAgregar,
  IconoAlerta,
  IconoCerrar,
  IconoImagen,
  IconoReloj,
  IconoSinSenal,
  IconoVolver,
} from '../iconos'

/**
 * La hoja «Enviar comentario» (maqueta v3, paneles 2-6;
 * docs/superpowers/specs/2026-12-22-feedback-design.md §Experiencia).
 *
 * Se monta recién DESPUÉS de la captura (la toma `ProveedorFeedback`): el velo,
 * la hoja y el bloqueo del scroll no salen nunca en la foto. Es un diálogo
 * propio y no un `<dialog>` nativo para que Esc y el toque afuera pasen
 * siempre por la confirmación (Chrome deja cerrar un `<dialog>` con un segundo
 * Esc aunque se cancele el primero).
 *
 * Accesibilidad: `role="dialog"` + `aria-modal`, foco al texto al abrir, Tab
 * no sale de la hoja, Esc y el velo cierran —con confirmación propia si hay
 * texto—, y el foco vuelve al disparador (lo hace el proveedor). Con el
 * teclado del teléfono abierto la hoja sube (`visualViewport`).
 */

export const CLAVE_BORRADOR = 'cancionero:feedback:borrador'

type Borrador = { texto: string; tipo: TipoFeedback | null }

/** La imagen que se envía: la captura de la pantalla o una foto agregada a mano. */
type Imagen = { archivo: File; url: string; origen: 'captura' | 'agregada' }

type Falla = { tipo: 'error'; mensaje: string; agotado: boolean } | { tipo: 'sin-conexion' }

const FOCUSABLES =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

const TIPOS: { valor: TipoFeedback; texto: string }[] = [
  { valor: 'falla', texto: 'Algo falla' },
  { valor: 'idea', texto: 'Una idea' },
]

function leerBorrador(): Borrador | null {
  try {
    const crudo = window.localStorage.getItem(CLAVE_BORRADOR)
    if (!crudo) return null
    const dato = JSON.parse(crudo) as Partial<Borrador>
    if (typeof dato.texto !== 'string' || dato.texto.trim() === '') return null
    const tipo = dato.tipo === 'falla' || dato.tipo === 'idea' ? dato.tipo : null
    return { texto: dato.texto.slice(0, TOPE_TEXTO), tipo }
  } catch {
    return null
  }
}

function guardarBorrador(borrador: Borrador) {
  try {
    window.localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(borrador))
  } catch {
    // Sin almacenamiento (modo privado lleno): el texto sigue en la hoja.
  }
}

function borrarBorrador() {
  try {
    window.localStorage.removeItem(CLAVE_BORRADOR)
  } catch {
    // Nada que hacer.
  }
}

const miles = (n: number) => n.toLocaleString('es-CL')

/** El alto del teclado del teléfono y el alto que queda visible. */
function useTeclado() {
  const [medida, setMedida] = useState<{ abajo: number; alto: number | null }>({
    abajo: 0,
    alto: null,
  })
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const ajustar = () => {
      const abajo = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
      // El alto visible solo importa con el teclado arriba; sin teclado manda
      // el `max-h` de la hoja.
      setMedida({ abajo, alto: abajo > 0 ? Math.round(vv.height) : null })
    }
    ajustar()
    vv.addEventListener('resize', ajustar)
    vv.addEventListener('scroll', ajustar)
    return () => {
      vv.removeEventListener('resize', ajustar)
      vv.removeEventListener('scroll', ajustar)
    }
  }, [])
  return medida
}

const BOTON =
  'tactil inline-flex min-h-12 items-center justify-center gap-2 rounded-full border px-5 text-base font-bold whitespace-nowrap disabled:cursor-default disabled:opacity-40'
const BOTON_BORDE = `${BOTON} border-borde-fuerte text-texto hover:bg-superficie-alta`
const BOTON_ACENTO = `${BOTON} border-acento bg-acento text-sobre-acento hover:brightness-110`

function Mensaje({
  icono,
  error,
  children,
}: {
  icono: ReactNode
  error?: boolean
  children: ReactNode
}) {
  return (
    <div
      role={error ? 'alert' : undefined}
      className={`mt-3 flex items-start gap-2.5 rounded-xl border bg-fondo p-3 text-[15px] leading-snug ${
        error ? 'border-peligro' : 'border-borde-fuerte'
      }`}
    >
      <span className={`mt-px shrink-0 ${error ? 'text-peligro' : 'text-texto-tenue'}`}>
        {icono}
      </span>
      <span className="min-w-0">{children}</span>
    </div>
  )
}

export default function HojaFeedback({
  reporte = null,
  captura,
  capturaUrl,
  contexto,
  ruta,
  quedan,
  onCerrar,
}: {
  /**
   * 2026-12-25 · «Reportar un error» de un canto: otro título, «Algo falla» ya
   * marcado y una ayuda que dice qué contar. El canto viaja en `contexto`.
   */
  reporte?: { titulo: string } | null
  captura: File | null
  capturaUrl: string | null
  contexto: Contexto
  ruta: string
  /** Cuántos le quedan hoy; `null` si no se pudo saber (sin red). */
  quedan: number | null
  onCerrar: (enviado: boolean) => void
}) {
  const tituloId = useId()
  const textoId = useId()
  const contadorId = useId()
  const confirmarId = useId()

  // El borrador de un envío sin señal vuelve al abrir (se lee una vez: la hoja
  // se monta recién cuando la persona la pide, nunca en el servidor).
  const [inicial] = useState(leerBorrador)
  const [texto, setTexto] = useState(inicial?.texto ?? '')
  // Un reporte de error arranca en «Algo falla» (se puede cambiar).
  const [tipo, setTipo] = useState<TipoFeedback | null>(reporte ? 'falla' : (inicial?.tipo ?? null))
  const [imagen, setImagen] = useState<Imagen | null>(
    captura && capturaUrl ? { archivo: captura, url: capturaUrl, origen: 'captura' } : null,
  )
  const [preparando, setPreparando] = useState(false)
  const [errorImagen, setErrorImagen] = useState<string | null>(null)
  const [vista, setVista] = useState<'hoja' | 'captura'>('hoja')
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [falla, setFalla] = useState<Falla | null>(null)
  // Con un borrador guardado, cerrar no pregunta ni lo borra: queda para después.
  const [conBorrador, setConBorrador] = useState(inicial !== null)
  const vez = useRef(0)

  const dialogo = useRef<HTMLDivElement>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  const botonVer = useRef<HTMLButtonElement>(null)
  const elegirArchivo = useRef<HTMLInputElement>(null)
  // La URL de la foto agregada es de esta hoja (la de la captura la suelta el
  // proveedor): se libera al cambiarla y al cerrar.
  const urlPropia = useRef<string | null>(null)
  const botonVolver = useRef<HTMLButtonElement>(null)
  const botonSeguir = useRef<HTMLButtonElement>(null)
  const teclado = useTeclado()

  const agotado = quedan === 0
  const largo = texto.length
  const hayTexto = texto.trim().length > 0

  // Foco al texto al abrir, con el cursor al final si volvió un borrador.
  useEffect(() => {
    const t = campo.current
    if (!t) {
      dialogo.current?.focus()
      return
    }
    t.focus({ preventScroll: true })
    t.setSelectionRange(t.value.length, t.value.length)
  }, [])

  useEffect(
    () => () => {
      if (urlPropia.current) URL.revokeObjectURL(urlPropia.current)
    },
    [],
  )

  // El fondo no se desplaza detrás de la hoja. La captura ya se tomó: el
  // proveedor monta esta hoja después de la foto.
  useEffect(() => {
    const html = document.documentElement
    const antes = html.style.overflow
    html.style.overflow = 'hidden'
    return () => {
      html.style.overflow = antes
    }
  }, [])

  function actualizarBorrador(siguiente: Borrador) {
    if (conBorrador) guardarBorrador(siguiente)
  }

  function cambiarTexto(valor: string) {
    setTexto(valor)
    actualizarBorrador({ texto: valor, tipo })
  }

  function elegirTipo(valor: TipoFeedback) {
    // Opcional: tocar la elegida la suelta.
    const nuevo = tipo === valor ? null : valor
    setTipo(nuevo)
    actualizarBorrador({ texto, tipo: nuevo })
  }

  function pedirCierre() {
    if (enviando) return
    // Con texto, siempre se pregunta: un borrador guardado también se puede
    // descartar (o guardarse para después).
    if (hayTexto) {
      setConfirmando(true)
      requestAnimationFrame(() => botonSeguir.current?.focus())
      return
    }
    onCerrar(false)
  }

  function descartar() {
    borrarBorrador()
    onCerrar(false)
  }

  /** Cierra y deja el borrador guardado para la próxima vez. */
  function guardarParaDespues() {
    guardarBorrador({ texto, tipo })
    onCerrar(false)
  }

  function seguirEscribiendo() {
    setConfirmando(false)
    requestAnimationFrame(() => campo.current?.focus())
  }

  function verCaptura() {
    setVista('captura')
    requestAnimationFrame(() => botonVolver.current?.focus())
  }

  function soltarUrlPropia() {
    if (urlPropia.current) URL.revokeObjectURL(urlPropia.current)
    urlPropia.current = null
  }

  function quitarImagen() {
    soltarUrlPropia()
    setImagen(null)
    setErrorImagen(null)
  }

  function ponerCaptura() {
    if (!captura || !capturaUrl) return
    soltarUrlPropia()
    setErrorImagen(null)
    setImagen({ archivo: captura, url: capturaUrl, origen: 'captura' })
  }

  function abrirGaleria() {
    if (preparando || enviando) return
    elegirArchivo.current?.click()
  }

  /**
   * Pegar en el texto una captura o una imagen copiada la deja como imagen del
   * comentario. Si lo copiado además trae texto (una imagen copiada de una
   * página), el texto se pega igual; si es solo la imagen, no se pega nada.
   */
  function alPegar(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const imagenPegada = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'))
    if (!imagenPegada || preparando || enviando) return
    if (!e.clipboardData.getData('text/plain')) e.preventDefault()
    void alElegirArchivo(imagenPegada)
  }

  async function alElegirArchivo(archivo: File | undefined) {
    if (!archivo) return
    setErrorImagen(null)
    if (!archivo.type.startsWith('image/')) {
      setErrorImagen('Ese archivo no es una imagen.')
      return
    }
    setPreparando(true)
    const lista = await prepararImagen(archivo)
    setPreparando(false)
    if (!lista) {
      setErrorImagen('No se pudo usar esa imagen. Prueba con otra.')
      return
    }
    soltarUrlPropia()
    const url = URL.createObjectURL(lista)
    urlPropia.current = url
    setImagen({ archivo: lista, url, origen: 'agregada' })
    requestAnimationFrame(() => botonVer.current?.focus())
  }

  function volverDeLaCaptura(dejarla: boolean) {
    if (!dejarla) quitarImagen()
    setVista('hoja')
    requestAnimationFrame(() => (dejarla ? botonVer.current : campo.current)?.focus())
  }

  function sinConexion() {
    guardarBorrador({ texto, tipo })
    setConBorrador(true)
    setFalla({ tipo: 'sin-conexion' })
  }

  async function enviar() {
    if (enviando || preparando || !hayTexto || agotado) return
    setFalla(null)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      sinConexion()
      return
    }

    const datos = new FormData()
    datos.set('texto', texto)
    if (tipo) datos.set('tipo', tipo)
    datos.set('ruta', ruta)
    datos.set('contexto', JSON.stringify(contexto))
    if (imagen) datos.set('imagen', imagen.archivo)

    setEnviando(true)
    try {
      const previo: EstadoEnvio = { ok: false, mensaje: null, quedan, vez: vez.current }
      const r = await enviarFeedback(previo, datos)
      vez.current = r.vez
      if (r.ok) {
        borrarBorrador()
        onCerrar(true)
        return
      }
      setFalla({
        tipo: 'error',
        mensaje: r.mensaje ?? 'No se pudo enviar.',
        agotado: r.quedan === 0,
      })
    } catch (e) {
      // Sin señal solo si el navegador lo dice o el fetch no llegó (TypeError:
      // «Failed to fetch»). Un 500 o un error del servidor es un error común:
      // se reintenta con el texto en la hoja, sin borrador.
      if (navigator.onLine === false || e instanceof TypeError) sinConexion()
      else setFalla({ tipo: 'error', mensaje: 'No se pudo enviar.', agotado: false })
    } finally {
      setEnviando(false)
    }
  }

  const alTeclado = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (vista === 'captura') volverDeLaCaptura(true)
      else if (confirmando) seguirEscribiendo()
      else pedirCierre()
      return
    }
    if (e.key !== 'Tab' || !dialogo.current) return
    // La trampa de foco: Tab y Mayús+Tab dan la vuelta dentro de la hoja.
    // Lo que está dentro de un `inert` (la hoja detrás de la captura a
    // pantalla completa) no cuenta: el foco no puede entrar ahí.
    const focusables = Array.from(dialogo.current.querySelectorAll<HTMLElement>(FOCUSABLES)).filter(
      (el) => !el.closest('[inert]') && (el.offsetParent !== null || el === document.activeElement),
    )
    if (focusables.length === 0) return
    const primero = focusables[0]
    const ultimo = focusables[focusables.length - 1]
    const activo = document.activeElement
    const adentro = activo instanceof Node && dialogo.current.contains(activo)
    if (e.shiftKey && (activo === primero || !adentro)) {
      e.preventDefault()
      ultimo.focus()
    } else if (!e.shiftKey && (activo === ultimo || !adentro)) {
      e.preventDefault()
      primero.focus()
    }
  })

  useEffect(() => {
    const escuchar = (e: KeyboardEvent) => alTeclado(e)
    document.addEventListener('keydown', escuchar)
    return () => document.removeEventListener('keydown', escuchar)
  }, [])

  const estiloHoja = {
    bottom: teclado.abajo,
    maxHeight: teclado.alto ? teclado.alto - 12 : undefined,
  }

  const etiquetaEnviar = enviando ? 'Enviando…' : falla ? 'Reintentar' : 'Enviar'

  return (
    <div data-captura="no" className="fixed inset-0 z-(--z-modal)">
      {/* El velo: tocarlo es como Cancelar. */}
      <div
        data-captura="no"
        aria-hidden
        onPointerDown={(e) => {
          if (e.button !== 0) return
          // El velo cierra en este toque: su `click` no puede caer en lo de
          // abajo (una fila de canto, un acorde).
          tragarElClicQueSigue()
          pedirCierre()
        }}
        className="absolute inset-0 bg-velo"
      />

      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        style={estiloHoja}
        className="absolute inset-x-0 mx-auto flex max-h-[92dvh] w-full max-w-xl flex-col overflow-y-auto overscroll-contain rounded-t-[22px] border-t border-borde-fuerte bg-superficie px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-texto outline-none"
      >
        {/* Con la captura a pantalla completa, la hoja de atrás queda inerte:
            el Tab no cae en lo que no se ve. */}
        <div inert={vista === 'captura'}>
          <div
            aria-hidden
            className="mx-auto mt-1 mb-3.5 h-1 w-10 shrink-0 rounded-full bg-borde-fuerte"
          />
          <h2
            id={tituloId}
            className="font-titulo text-[22px] leading-tight font-extrabold tracking-[-0.02em]"
          >
            {reporte ? 'Reportar un error' : 'Enviar comentario'}
          </h2>
          <p className="mt-1 text-sm leading-snug text-texto-tenue">
            {reporte ? (
              <>
                En «{reporte.titulo}». ¿Un acorde mal, una estrofa que falta, la letra distinta? Solo lo
                lee el admin de CantaCenit.
              </>
            ) : (
              'Solo lo lee el admin de CantaCenit.'
            )}
          </p>

          {agotado ? (
            <>
              <Mensaje icono={<IconoReloj tamano={20} />}>
                Ya enviaste 5 hoy. Mañana puedes mandar más.
              </Mensaje>
              <div className="mt-4 flex justify-end">
                <button type="button" onClick={() => onCerrar(false)} className={BOTON_BORDE}>
                  Cerrar
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mt-3.5 flex items-center gap-3 rounded-xl border border-borde bg-fondo p-2">
                <span className="relative shrink-0">
                  {imagen ? (
                    <button
                      ref={botonVer}
                      type="button"
                      onClick={verCaptura}
                      aria-label="Ver la imagen"
                      className="grid h-16 w-12 place-items-center overflow-hidden rounded-md bg-superficie-alta"
                    >
                      {/* Una vista de un blob local: next/image no aplica. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imagen.url}
                        alt=""
                        className={`size-full ${imagen.origen === 'captura' ? 'object-cover object-top' : 'object-cover'}`}
                      />
                    </button>
                  ) : (
                    <span className="grid h-16 w-12 place-items-center rounded-md bg-superficie-alta text-texto-tenue">
                      <IconoImagen tamano={18} />
                    </span>
                  )}
                  {imagen && (
                    <button
                      type="button"
                      onClick={quitarImagen}
                      disabled={enviando}
                      aria-label="Quitar la imagen"
                      className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full border border-borde-fuerte bg-superficie text-texto shadow-sm after:absolute after:-inset-2 after:content-[''] hover:bg-superficie-alta disabled:opacity-40"
                    >
                      <IconoCerrar tamano={14} />
                    </button>
                  )}
                </span>
                <span className="min-w-0 flex-1 text-sm leading-snug">
                  {preparando
                    ? 'Preparando la imagen…'
                    : imagen
                      ? imagen.origen === 'captura'
                        ? 'Captura de esta pantalla'
                        : 'Imagen agregada'
                      : 'Sin imagen'}
                  <small className="block text-[13px] text-texto-tenue">
                    {imagen
                      ? 'Se borra 30 días después de revisarse'
                      : captura
                        ? 'Se envía solo tu texto'
                        : 'No se pudo tomar la captura'}
                  </small>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <button
                    type="button"
                    onClick={abrirGaleria}
                    disabled={preparando || enviando}
                    aria-busy={preparando || undefined}
                    className="tactil inline-flex items-center gap-1.5 rounded-lg px-2.5 text-[15px] font-bold text-texto hover:bg-superficie-alta disabled:opacity-40"
                  >
                    <IconoAgregar tamano={18} />
                    {imagen ? 'Cambiar' : 'Agregar imagen'}
                  </button>
                  {!imagen && captura && capturaUrl && (
                    <button
                      type="button"
                      onClick={ponerCaptura}
                      disabled={preparando || enviando}
                      className="tactil inline-flex items-center rounded-lg px-2.5 text-[15px] font-bold text-texto-tenue hover:bg-superficie-alta disabled:opacity-40"
                    >
                      Poner la captura
                    </button>
                  )}
                </span>
                <input
                  ref={elegirArchivo}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const archivo = e.target.files?.[0]
                    // Vacía el campo: elegir la misma foto otra vez vuelve a avisar.
                    e.target.value = ''
                    void alElegirArchivo(archivo)
                  }}
                />
              </div>
              {errorImagen && (
                <Mensaje error icono={<IconoAlerta tamano={20} />}>
                  {errorImagen}
                </Mensaje>
              )}

              <div
                role="radiogroup"
                aria-label="Tipo, opcional"
                className="mt-3.5 flex flex-wrap gap-2"
              >
                {TIPOS.map((t, i) => {
                  const elegido = tipo === t.valor
                  // Sin elección, el primero recibe el Tab; con elección, el elegido.
                  const enfocable = tipo ? elegido : i === 0
                  return (
                    <button
                      key={t.valor}
                      type="button"
                      role="radio"
                      aria-checked={elegido}
                      tabIndex={enfocable ? 0 : -1}
                      disabled={enviando}
                      onClick={() => elegirTipo(t.valor)}
                      onKeyDown={(e) => {
                        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
                          return
                        e.preventDefault()
                        const otro = TIPOS[(i + 1) % TIPOS.length]
                        setTipo(otro.valor)
                        actualizarBorrador({ texto, tipo: otro.valor })
                        const hermano =
                          e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
                            '[role="radio"]',
                          )[(i + 1) % TIPOS.length]
                        hermano?.focus()
                      }}
                      className={`tactil inline-flex items-center rounded-full border px-4 text-[15px] ${
                        elegido
                          ? 'border-texto bg-texto font-bold text-fondo'
                          : 'border-borde-fuerte text-texto hover:bg-superficie-alta'
                      }`}
                    >
                      {t.texto}
                    </button>
                  )
                })}
              </div>

              <label htmlFor={textoId} className="mt-3.5 block text-[15px] font-bold">
                Cuéntanos
              </label>
              <textarea
                ref={campo}
                id={textoId}
                value={texto}
                onChange={(e) => cambiarTexto(e.target.value)}
                onPaste={alPegar}
                readOnly={enviando}
                maxLength={TOPE_TEXTO}
                rows={4}
                placeholder={
                  reporte
                    ? '¿Qué está mal y dónde? Ej.: en el coro, el segundo acorde es Am'
                    : '¿Qué pasó? ¿Qué estabas haciendo? (Puedes pegar una imagen)'
                }
                aria-describedby={mostrarContador(largo) ? contadorId : undefined}
                className="mt-2 min-h-26 w-full shrink-0 resize-none rounded-xl border border-borde-fuerte bg-fondo p-3 text-base leading-[1.45] text-texto placeholder:text-texto-tenue focus:outline-2 focus:outline-offset-1 focus:outline-acento"
              />
              {mostrarContador(largo) && (
                <p
                  id={contadorId}
                  className="mt-1 text-right text-[13px] text-texto-tenue tabular-nums"
                >
                  {miles(largo)} / {miles(TOPE_TEXTO)}
                </p>
              )}

              {quedan === 1 && !falla && (
                <Mensaje icono={<IconoReloj tamano={20} />}>Te queda 1 comentario hoy.</Mensaje>
              )}

              {falla?.tipo === 'error' && (
                <Mensaje error icono={<IconoAlerta tamano={20} />}>
                  {falla.mensaje} Tu texto sigue aquí.
                </Mensaje>
              )}
              {falla?.tipo === 'sin-conexion' && (
                <Mensaje error icono={<IconoSinSenal tamano={20} />}>
                  Sin conexión: tu texto queda guardado y lo mandas cuando vuelva la señal.
                </Mensaje>
              )}

              {confirmando ? (
                <div
                  role="group"
                  aria-labelledby={confirmarId}
                  className="mt-3 rounded-xl border border-borde-fuerte bg-fondo p-3"
                >
                  <p id={confirmarId} className="text-[15px] font-bold">
                    ¿Descartar lo que escribiste?
                  </p>
                  {conBorrador && (
                    <p className="mt-1 text-sm text-texto-tenue">
                      Está guardado en este teléfono: puedes dejarlo para después.
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap justify-end gap-2">
                    <button
                      ref={botonSeguir}
                      type="button"
                      onClick={seguirEscribiendo}
                      className={BOTON_BORDE}
                    >
                      Seguir escribiendo
                    </button>
                    {conBorrador && (
                      <button type="button" onClick={guardarParaDespues} className={BOTON_BORDE}>
                        Guardar para después
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={descartar}
                      className={`${BOTON} border-peligro bg-peligro text-sobre-peligro hover:brightness-110`}
                    >
                      Descartar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={pedirCierre}
                    disabled={enviando}
                    className={BOTON_BORDE}
                  >
                    Cancelar
                  </button>
                  {!(falla?.tipo === 'error' && falla.agotado) && (
                    <button
                      type="button"
                      onClick={enviar}
                      disabled={!hayTexto || enviando || preparando}
                      aria-busy={enviando || undefined}
                      className={BOTON_ACENTO}
                    >
                      {etiquetaEnviar}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* La captura a pantalla completa, antes de mandarla (maqueta, panel 3). */}
        {vista === 'captura' && imagen && (
          <div className="fixed inset-0 flex flex-col bg-fondo text-texto">
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <button
                ref={botonVolver}
                type="button"
                onClick={() => volverDeLaCaptura(true)}
                className="tactil inline-flex items-center gap-1.5 rounded-lg px-2.5 text-[15px] font-bold hover:bg-superficie"
              >
                <IconoVolver tamano={20} />
                Volver
              </button>
              <span className="text-sm text-texto-tenue">
                {imagen.origen === 'captura' ? 'Captura que se enviará' : 'Imagen que se enviará'}
              </span>
              <span aria-hidden className="w-[4.5rem]" />
            </div>
            <div className="mx-7 flex min-h-0 flex-1 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imagen.url}
                alt={
                  imagen.origen === 'captura'
                    ? 'La captura de la pantalla donde estabas'
                    : 'La imagen que agregaste'
                }
                className="max-h-full max-w-full rounded-[14px] border border-borde-fuerte object-contain"
              />
            </div>
            {imagen.origen === 'captura' && (
              <p className="mt-3 px-6 text-center text-[13px] leading-snug text-texto-tenue">
                Los teléfonos, correos y fichas de otras personas salen tapados.
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2.5 p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
              <button
                type="button"
                onClick={() => volverDeLaCaptura(false)}
                className={BOTON_BORDE}
              >
                Quitar imagen
              </button>
              <button
                type="button"
                onClick={() => volverDeLaCaptura(true)}
                className={`${BOTON} border-texto bg-texto text-fondo hover:brightness-110`}
              >
                Dejarla
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
