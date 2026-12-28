'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { normalizarSemitonos } from '@/lib/motores/transponer'
import {
  NOMBRES_TAMANO,
  PIXELES,
  TAMANOS,
  cambiarTamano,
  presetDePixeles,
  type TamanoDeLetra,
} from '@/lib/motores/tamano-letra'
import { resumenDelTono } from '@/lib/motores/lectura-escenario'
import { VELOCIDAD_MAX, VELOCIDAD_MIN } from '@/lib/motores/autoscroll'
import { columnasEnPantalla, type Columnas } from '@/lib/motores/hoja-lectura'
import {
  guardarBasico,
  guardarColumnas,
  guardarMostrarAcordes,
  guardarTamanoLetra,
  guardarTransposicion,
  volverAAjustarLetra,
} from '@/app/repertorio/[cantoId]/acciones'
import { useAutoScroll } from '@/app/repertorio/[cantoId]/auto-scroll'
import { guardarHerramienta } from '@/app/herramientas/acciones'
import { cambiarTono } from '@/app/misas/acciones'
import { fijarTonoEnCancionero } from '@/app/cancioneros/acciones'
import { Button, buttonVariants } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { Slider } from '@/components/ui/slider'
import { Toggle } from '@/components/ui/toggle'
import { useDiagramas } from '@/app/repertorio/[cantoId]/diagramas'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { EVENTO_CERRAR, useDisparadorFeedback } from './feedback/disparador-feedback'
import { cambiarTema, IconoTemaActual } from './conmutador-tema'
import { usePantallaAncha } from './pantalla-ancha'
import {
  IconoAcordes,
  IconoAgregar,
  IconoCambiar,
  IconoAlerta,
  IconoComentario,
  IconoDesplegar,
  IconoDiagrama,
  IconoEditar,
  IconoImprimir,
  IconoMasOpciones,
  IconoOriginal,
  IconoPausa,
  IconoQuitar,
  IconoReproducir,
  IconoSeguir,
  IconoVolver,
} from './iconos'

type Desplegable = 'tono' | 'letra' | 'mas'

/**
 * La barra de lectura C (2026-12-25, `docs/superpowers/specs/2026-12-25-barra-lectura-c-design.md`).
 *
 * Reemplaza a la barra Escenario y a su panel plegable: una sola fila fija
 * abajo con cuatro botones, cada uno con su desplegable hacia arriba:
 *
 *   · `F# ▾` — tono −♪/+♪, «+2 · original E» y «Volver a la original»; dentro de
 *     una celebración, las reglas de H27 (el director fija, el resto ve). Abajo,
 *     «Acordes básicos» (2026-12-25): de la persona y del canto, también en una
 *     celebración con el tono fijado.
 *   · «Letra» — a un toque, solo la letra (sin acordes) y de vuelta.
 *   · el diagrama — abre la hoja de diagramas de H5 desde el primer acorde.
 *   · `Aa`  — −A/+A, velocidad del avance y notación C D E / Do Re Mi.
 *   · `▶`   — desplazar solo / pausar, a UN toque (auditoría UX 2026-12-25:
 *     en plena misa pausar no puede pedir abrir un panel). La velocidad vive
 *     en `Aa`; el botón no lleva número ni relleno ámbar: lo único cálido de la
 *     lectura es el acorde (DESIGN.md).
 *   · `⋯`   — sirve para, editar acordes, editar el canto, comparar con otra versión (solo el
 *     admin), imprimir, reportar un error, enviar comentario y cambiar el tema.
 *
 * La opción elegida de un grupo va en MARFIL (fondo texto, letra fondo); el
 * ámbar queda para el tono y los acordes.
 *
 * Al pie, «Anterior» y «Siguiente» dentro de una celebración: volver un canto
 * no puede obligar a abrir la lista.
 *
 * Mismas actions y mismas reglas que antes: el tono con `guardarTransposicion`
 * (o `cambiarTono` si el director fija el de la celebración), el tamaño con
 * `guardarTamanoLetra`, los acordes con `guardarMostrarAcordes` y la notación
 * con la herramienta `notacion_latina`. Todo con `useOptimistic` +
 * `router.refresh()`. El auto-scroll vive en la barra, que no se desmonta: cerrar
 * un desplegable no detiene la letra que avanza sola.
 */
export default function BarraLecturaEscenario({
  cantoId,
  tituloCanto,
  coroId,
  transposicion,
  tonalidad,
  tonalidadOriginal,
  mostrarTono,
  cejilla,
  misa,
  cancionero,
  tamanoLetra,
  ajustada = false,
  columnas = 1,
  mostrarAcordes,
  basico,
  latina,
  verNotacion = true,
  siguiente,
  anterior,
  sirvePara,
  editarHref,
  editarAcordesHref,
  compararHref,
}: {
  cantoId: string
  /** El nombre del canto: viaja en «Reportar un error». */
  tituloCanto: string
  coroId: string
  /** Semitonos respecto del cifrado guardado. */
  transposicion: number
  /** La tonalidad que se ve, ya nombrada (americana o latina); null = sin declarar. */
  tonalidad: string | null
  /** La tonalidad original, ya nombrada, para «+2 · original E». */
  tonalidadOriginal: string | null
  /** H11 · Con los acordes apagados el tono no cambia la pantalla: no se muestra. */
  mostrarTono: boolean
  /**
   * 2026-12-25 · «Cejilla 2 · tocas G, suena A», ya armado por `textoCejilla`;
   * null sin cejilla. `tonalidad` es siempre la que SUENA.
   */
  cejilla?: string | null
  /** H27 · Dentro de una celebración, el tono fijado por el director manda. */
  misa?: { misaId: string; filaId: string; fijado: boolean; puedeFijar: boolean }
  /**
   * Cancioneros personales (2026-12-25): el tono lo fija el dueño para cada
   * fila; quien lo recibe compartido lo ve fijado y no lo cambia.
   */
  cancionero?: { cancioneroId: string; filaId: string; fijado: boolean; puedeFijar: boolean }
  /** El tamaño de letra vigente, en px. */
  tamanoLetra: number
  /** 2026-12-27 · La letra se ajusta al ancho (nunca eligió tamaño, o volvió a ajustar). */
  ajustada?: boolean
  /** 2026-12-25 · Una o dos columnas (`preferencias_perfil.columnas`). */
  columnas?: Columnas
  /** H11 · La preferencia de acordes de esta persona. */
  mostrarAcordes: boolean
  /** Acordes básicos para este canto (`preferencias_lectura.basico`). */
  basico: boolean
  /** La herramienta Do-Re-Mi (`notacion_latina`) de esta persona. */
  latina: boolean
  verNotacion?: boolean
  /** La fila «Siguiente» con el nombre del próximo canto; `titulo: null` =
   * «Terminar la celebración». Sin prop, la fila no se dibuja (repertorio). */
  siguiente?: { href: string; titulo: string | null }
  /** El canto anterior de la celebración; sin prop (primer canto o repertorio), no hay botón. */
  anterior?: string
  /** «Sirve para» (Matrimonio, Bautizo), ya armado; solo si esta persona puede. */
  sirvePara?: ReactNode
  /** «Editar el canto», solo para quien hoy puede editarlo. */
  editarHref?: string
  /** «Comparar con otra versión» (2026-12-25), solo para el admin (`comparar_version`). */
  compararHref?: string
  /**
   * «Editar acordes» (2026-12-25): el modo de mover acordes sobre la letra.
   * Solo la ficha del repertorio lo pasa, y solo con `editar_canto`; en una
   * celebración no se edita.
   */
  editarAcordesHref?: string
}) {
  const router = useRouter()
  const [, iniciarTransicion] = useTransition()
  const [tonoOptimista, aplicarTono] = useOptimistic(transposicion)
  const [tamanoOptimista, aplicarTamano] = useOptimistic(tamanoLetra)
  const [ajustadaOptimista, aplicarAjustada] = useOptimistic(ajustada)
  const [acordesOptimista, aplicarAcordes] = useOptimistic(mostrarAcordes)
  const [latinaOptimista, aplicarLatina] = useOptimistic(latina)
  const [basicoOptimista, aplicarBasico] = useOptimistic(basico)
  const [columnasOptimista, aplicarColumnas] = useOptimistic(columnas)
  const [aviso, setAviso] = useState<string | null>(null)
  const [abierto, setAbierto] = useState<Desplegable | null>(null)
  const pantallaAncha = usePantallaAncha()
  // En dos columnas el avance automático se apaga: se lee una columna y se
  // vuelve arriba a la otra, no hay hacia dónde desplazar (diseño §3).
  const dosColumnas = columnasEnPantalla(columnasOptimista, pantallaAncha) === 2
  const scroll = useAutoScroll(dosColumnas)
  const diagramas = useDiagramas()
  const botonMas = useRef<HTMLButtonElement>(null)

  // «Enviar comentario» cierra el desplegable antes de la captura de pantalla.
  useEffect(() => {
    const alCerrar = () => setAbierto(null)
    window.addEventListener(EVENTO_CERRAR, alCerrar)
    return () => window.removeEventListener(EVENTO_CERRAR, alCerrar)
  }, [])

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 5000)
    return () => clearTimeout(t)
  }, [aviso])

  const comentario = useDisparadorFeedback(() => botonMas.current)
  // «Reportar un error» (2026-12-25): la misma hoja de comentarios, con «Algo
  // falla» marcado y el canto —id, nombre y el tono que se miraba— de contexto.
  // Para todo el coro: quien canta también ve una letra distinta.
  const reportar = useDisparadorFeedback(() => botonMas.current, {
    cantoId,
    titulo: tituloCanto,
    tono: acordesOptimista ? tonalidad : null,
  })

  // H27 · El tono lo fijó el director y quien mira no puede cambiarlo: se
  // muestra, pero sin botones que harían creer que sí.
  const fijo = misa ?? cancionero
  // Cómo se nombra lo que fija el tono, en los textos del desplegable.
  const deQuien = cancionero ? 'del cancionero' : 'de la celebración'
  const soloVer = !!fijo?.fijado && !fijo.puedeFijar
  // El director, con el tono fijado: puede quitarlo (vuelve a «cada uno con el suyo»).
  const quitaElDeLaMisa = !!fijo?.fijado && fijo.puedeFijar
  const enOriginal = tonoOptimista === 0
  const signo = tonoOptimista > 0 ? `+${tonoOptimista}` : `${tonoOptimista}`
  const nombreTono = tonalidad ?? (fijo?.fijado ? signo : '—')

  function transponer(nueva: number | null) {
    iniciarTransicion(async () => {
      if (nueva !== null) aplicarTono(nueva)
      const r = misa?.puedeFijar
        ? await cambiarTono({ misaId: misa.misaId, filaId: misa.filaId, transposicion: nueva })
        : cancionero?.puedeFijar
          ? await fijarTonoEnCancionero({ id: cancionero.cancioneroId, filaId: cancionero.filaId, transposicion: nueva })
        : await guardarTransposicion({ cantoId, coroId, transposicion: nueva ?? 0 })
      if (!r.ok) setAviso(r.error)
      router.refresh()
    })
  }

  function elegirTamano(preset: TamanoDeLetra) {
    const nuevo = PIXELES[preset]
    if (nuevo === tamanoOptimista && !ajustadaOptimista) return
    iniciarTransicion(async () => {
      aplicarTamano(nuevo)
      aplicarAjustada(false)
      const r = await guardarTamanoLetra(nuevo)
      if (!r.ok) setAviso(r.error)
      router.refresh()
    })
  }

  function ajustarAlAncho() {
    if (ajustadaOptimista) return
    iniciarTransicion(async () => {
      aplicarAjustada(true)
      const r = await volverAAjustarLetra()
      if (!r.ok) setAviso(r.error)
      router.refresh()
    })
  }

  function elegirColumnas(n: Columnas) {
    if (n === columnasOptimista) return
    if (n === 2 && scroll.andando) scroll.alternar()
    iniciarTransicion(async () => {
      aplicarColumnas(n)
      const r = await guardarColumnas(n)
      if (!r.ok) setAviso(r.error)
      router.refresh()
    })
  }

  function alternarAcordes(prender: boolean) {
    if (prender === acordesOptimista) return
    iniciarTransicion(async () => {
      aplicarAcordes(prender)
      const r = await guardarMostrarAcordes(prender)
      if (!r.ok) setAviso(r.error)
      router.refresh()
    })
  }

  // Acordes básicos (docs/superpowers/specs/2026-12-25-acordes-basicos-design.md):
  // la simplificación la hace el servidor al pintar; acá solo se guarda la
  // bandera, que es de la persona aunque el tono lo haya fijado el director.
  function alternarBasico(prender: boolean) {
    if (prender === basicoOptimista) return
    iniciarTransicion(async () => {
      aplicarBasico(prender)
      const r = await guardarBasico({ cantoId, coroId, basico: prender })
      if (!r.ok) setAviso(r.error)
      router.refresh()
    })
  }

  function elegirNotacion(enLatina: boolean) {
    if (enLatina === latinaOptimista) return
    iniciarTransicion(async () => {
      aplicarLatina(enLatina)
      await guardarHerramienta({ herramienta: 'notacion_latina', prender: enLatina })
      router.refresh()
    })
  }

  function imprimir() {
    setAbierto(null)
    requestAnimationFrame(() => window.print())
  }

  const alCambiar = (cual: Desplegable) => (abrir: boolean) =>
    setAbierto((actual) => (abrir ? cual : actual === cual ? null : actual))

  const presetActual = presetDePixeles(tamanoOptimista)
  // El ancho de un desplegable a 360 px: nunca más que la pantalla menos un margen.
  const anchoDesplegable = 'w-[min(18rem,calc(100vw-1rem))]'
  // El desplegable nunca sale en la captura de un comentario (2026-12-22).
  const propsDesplegable = { side: 'top' as const, sideOffset: 8, 'data-captura': 'no', 'data-barra-desplegable': '' }

  return (
    <div data-barra-lectura className="border-t border-borde bg-fondo pb-[env(safe-area-inset-bottom)]">
      {aviso && (
        <p role="status" className="mx-auto max-w-2xl px-4 pt-1 text-xs text-peligro">
          {aviso}
        </p>
      )}

      <div
        id="controles-lectura"
        className="mx-auto flex w-full max-w-2xl items-center justify-between gap-0.5 px-1.5 py-1.5 min-[360px]:gap-1 min-[360px]:px-2 sm:justify-center sm:gap-3"
      >
        {/* «Letra» (2026-12-25, inspirado en AcordesWeb): a un toque se pasa a
            solo letra, para quien canta y no toca; otro toque vuelve a los
            acordes. Es la MISMA preferencia `mostrar_acordes` de siempre (H11),
            no un estado aparte. Un solo botón y no un segmentado Acordes|Letra:
            a 360 px no entraban los dos junto al tono y los diagramas. */}
        <Toggle
          variant="outline"
          size="lg"
          pressed={!acordesOptimista}
          onPressedChange={(soloLetra) => alternarAcordes(!soloLetra)}
          aria-label="Solo la letra, sin acordes"
          className="shrink-0 px-2.5"
        >
          Letra
        </Toggle>

        {/* F# ▾ — el tono. Con los acordes apagados no hay tono que mirar (H11). */}
        {mostrarTono ? (
          <Popover open={abierto === 'tono'} onOpenChange={alCambiar('tono')}>
            <PopoverTrigger
              render={<Button variant="outline" size="lg" className="min-w-14 gap-1 px-2" />}
              aria-label={
                (fijo?.fijado
                  ? `Tono ${deQuien}, ${tonalidad ?? `${signo} semitonos`}`
                  : enOriginal
                    ? `Tono, ${tonalidad ?? 'sin tonalidad'}, el original`
                    : `Tono, ${tonalidad ?? ''} ${signo} semitonos`) + (cejilla ? `. ${cejilla}` : '')
              }
            >
              <span className="font-cifrado text-lg leading-none font-bold text-acorde">{nombreTono}</span>
              <IconoDesplegar tamano={16} data-icon="inline-end" className="text-texto-tenue" />
            </PopoverTrigger>
            <PopoverContent {...propsDesplegable} align="start" className={cn(anchoDesplegable, 'gap-3 p-3')}>
              <h3 className="text-sm font-bold text-muted-foreground">Tono</h3>
              <div className="flex items-center justify-between gap-3">
                {!soloVer ? (
                  <Button
                    variant="outline"
                    size="lg"
                    className="gap-0.5 px-2.5"
                    aria-label={fijo?.puedeFijar ? `Bajar el tono ${deQuien}` : 'Bajar un semitono'}
                    onClick={() => transponer(normalizarSemitonos(tonoOptimista - 1))}
                  >
                    <IconoQuitar tamano={18} />
                    <IconoAcordes tamano={18} />
                  </Button>
                ) : (
                  <span className="h-11 w-16" />
                )}
                <div className="flex min-w-0 flex-col items-center text-center" aria-live="polite">
                  <span className="font-cifrado text-3xl leading-none font-bold text-acorde">{nombreTono}</span>
                  <span className="mt-1 text-xs text-muted-foreground">
                    {resumenDelTono({ semitonos: tonoOptimista, original: tonalidadOriginal, fijado: !!misa?.fijado })}
                  </span>

                </div>
                {!soloVer ? (
                  <Button
                    variant="outline"
                    size="lg"
                    className="gap-0.5 px-2.5"
                    aria-label={fijo?.puedeFijar ? `Subir el tono ${deQuien}` : 'Subir un semitono'}
                    onClick={() => transponer(normalizarSemitonos(tonoOptimista + 1))}
                  >
                    <IconoAgregar tamano={18} />
                    <IconoAcordes tamano={18} />
                  </Button>
                ) : (
                  <span className="h-11 w-16" />
                )}
              </div>
              {/* La cejilla la pone quien dirige: acá solo se lee, en su propia
                  fila para que no se parta entre los botones. Los acordes de la
                  pantalla son los que se tocan; el tono de arriba, el que suena. */}
              {cejilla && (
                <p className="text-center text-sm font-semibold text-texto" aria-live="polite">
                  {cejilla}
                </p>
              )}
              {quitaElDeLaMisa ? (
                <Button variant="ghost" size="lg" className="self-center" onClick={() => transponer(null)}>
                  <IconoOriginal tamano={18} data-icon="inline-start" />
                  Quitar el tono {deQuien}
                </Button>
              ) : (
                !enOriginal &&
                !soloVer && (
                  <Button variant="ghost" size="lg" className="self-center" onClick={() => transponer(0)}>
                    <IconoOriginal tamano={18} data-icon="inline-start" />
                    Volver a la original
                  </Button>
                )
              )}
              {soloVer && (
                <p className="text-center text-xs text-muted-foreground">{cancionero ? 'Lo fijó quien armó el cancionero.' : 'Lo fijó quien dirige la celebración.'}</p>
              )}
              <Separator />
              {/* Acordes básicos: va con el tono porque los dos cambian los
                  acordes que se tocan; con «Letra» no hay acordes y este
                  desplegable ni se ofrece. */}
              <div className="flex min-h-11 items-center justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm">Acordes básicos</span>
                  <span className="text-xs text-muted-foreground">Sin 7M, sus ni bajo</span>
                </span>
                <Toggle
                  variant="outline"
                  size="lg"
                  pressed={basicoOptimista}
                  onPressedChange={alternarBasico}
                  aria-label="Acordes básicos"
                  className="shrink-0 px-3"
                >
                  Básico
                </Toggle>
              </div>
            </PopoverContent>
          </Popover>
        ) : null}

        {/* Los diagramas de acordes a un toque (2026-12-25): abre la MISMA hoja
            de H5 que se abre tocando un acorde, desde el primero del canto. Sin
            acordes en pantalla (modo Letra) no hay nada que dibujar. */}
        {acordesOptimista && diagramas.acordes.length > 0 && (
          <Toggle
            variant="outline"
            size="lg"
            pressed={diagramas.foco !== null}
            onPressedChange={(abrir) => (abrir ? diagramas.abrirEn(diagramas.acordes[0]) : diagramas.cerrar())}
            aria-label={diagramas.foco !== null ? 'Cerrar los diagramas de acordes' : 'Ver los diagramas de acordes'}
            className="shrink-0"
          >
            <IconoDiagrama className="size-5" />
          </Toggle>
        )}

        {/* Aa — tamaño de letra y notación. */}
        <Popover open={abierto === 'letra'} onOpenChange={alCambiar('letra')}>
          <PopoverTrigger
            render={<Button variant="outline" size="icon-lg" />}
            aria-label={`Aa, tamaño de letra y velocidad, ahora ${ajustadaOptimista ? 'ajustada al ancho' : NOMBRES_TAMANO[presetActual]}`}
          >
            <span className="text-base leading-none font-bold" aria-hidden>
              Aa
            </span>
          </PopoverTrigger>
          <PopoverContent
            {...propsDesplegable}
            aria-label="Tamaño de letra, velocidad y notación"
            className={cn(anchoDesplegable, 'gap-1 p-3')}
          >
            {/* La fila rápida (AcordesWeb, 2026-12-25): −A / +A de a un preset,
                con topes en Pequeño y Grande, sin elegir de la lista. */}
            <div className="flex items-center justify-between gap-3 pb-1">
              <Button
                variant="outline"
                size="lg"
                className="gap-0.5 px-2.5"
                aria-label="Letra más chica"
                disabled={!ajustadaOptimista && presetActual === TAMANOS[0]}
                onClick={() => elegirTamano(presetDePixeles(cambiarTamano(tamanoOptimista, -1)))}
              >
                <IconoQuitar tamano={18} />
                <span className="text-sm font-bold" aria-hidden>
                  A
                </span>
              </Button>
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {ajustadaOptimista ? 'Al ancho' : NOMBRES_TAMANO[presetActual]}
              </span>
              <Button
                variant="outline"
                size="lg"
                className="gap-0.5 px-2.5"
                aria-label="Letra más grande"
                disabled={!ajustadaOptimista && presetActual === TAMANOS[TAMANOS.length - 1]}
                onClick={() => elegirTamano(presetDePixeles(cambiarTamano(tamanoOptimista, 1)))}
              >
                <IconoAgregar tamano={18} />
                <span className="text-base font-bold" aria-hidden>
                  A
                </span>
              </Button>
            </div>
            {/* 2026-12-27 · «Ajustar al ancho»: la letra se achica lo justo para
                que el verso más largo quepa, sin bajar de 20 px. Es lo que ve
                quien nunca eligió tamaño; −A/+A lo fijan en un preset. */}
            <div className="flex min-h-11 items-center justify-between gap-3">
              <span className="flex min-w-0 flex-col">
                <span className="text-sm">Ajustar al ancho</span>
                <span className="text-xs text-muted-foreground">Lo más grande que quepa</span>
              </span>
              <Toggle
                variant="outline"
                size="lg"
                pressed={ajustadaOptimista}
                onPressedChange={(prender) => prender && ajustarAlAncho()}
                aria-label="Ajustar la letra al ancho"
                className="shrink-0 px-3"
              >
                Ajustar
              </Toggle>
            </div>
            {/* La velocidad del avance (antes en su propio panel, detrás del
                botón ▶ 6): se ajusta una vez y se olvida; el botón queda para
                andar y pausar. En dos columnas el avance no corre. */}
            {!dosColumnas && (
              <div className="flex min-h-11 items-center gap-3">
                <span className="shrink-0 text-sm">Velocidad</span>
                <Slider
                  value={[scroll.velocidad]}
                  min={VELOCIDAD_MIN}
                  max={VELOCIDAD_MAX}
                  step={1}
                  onValueChange={(v) => scroll.setVelocidad(Array.isArray(v) ? v[0] : v)}
                  etiqueta="Velocidad del desplazamiento"
                  textoDelValor={(v) => `${v} de ${VELOCIDAD_MAX}`}
                  className="flex-1"
                />
                <span className="w-5 shrink-0 text-right text-sm font-bold tabular-nums" aria-hidden>
                  {scroll.velocidad}
                </span>
              </div>
            )}
            {/* Columnas (2026-12-25): solo en pantallas anchas; en el teléfono
                no entran dos columnas de cifrado legibles. */}
            <div className="hidden min-h-11 items-center justify-between gap-3 lg:flex">
              <span className="text-sm">Columnas</span>
              <ToggleGroup
                variant="outline"
                size="lg"
                spacing={1}
                value={[String(columnasOptimista)]}
                onValueChange={(v) => v[0] && elegirColumnas(v[0] === '2' ? 2 : 1)}
                aria-label="Columnas del cifrado"
              >
                <ToggleGroupItem value="1" aria-label="Una columna" className="min-w-11 tabular-nums">
                  1
                </ToggleGroupItem>
                <ToggleGroupItem value="2" aria-label="Dos columnas" className="min-w-11 tabular-nums">
                  2
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            {verNotacion && (
              <div className="flex min-h-11 items-center justify-between gap-3">
                <span className="text-sm">Notación</span>
                <ToggleGroup
                  variant="outline"
                  size="lg"
                  spacing={1}
                  value={[latinaOptimista ? 'latina' : 'americana']}
                  onValueChange={(v) => v[0] && elegirNotacion(v[0] === 'latina')}
                  aria-label="Notación de los acordes"
                >
                  <ToggleGroupItem value="americana" aria-label="Notación americana, C D E" className="font-cifrado">
                    C D E
                  </ToggleGroupItem>
                  <ToggleGroupItem value="latina" aria-label="Acordes en Do-Re-Mi" className="font-cifrado">
                    Do Re Mi
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            )}
          </PopoverContent>
        </Popover>

        {/* ▶ — el avance, a un toque: anda y pausa. En dos columnas no corre:
            se muestra apagado y dice por qué. */}
        <Button
          variant="outline"
          size="icon-lg"
          disabled={dosColumnas}
          aria-pressed={dosColumnas ? undefined : scroll.andando}
          aria-label={
            dosColumnas
              ? 'El avance automático no corre en dos columnas'
              : scroll.andando
                ? 'Pausar el desplazamiento'
                : 'Desplazar solo'
          }
          title={dosColumnas ? 'El avance automático no corre en dos columnas' : undefined}
          onClick={scroll.alternar}
          className="shrink-0"
        >
          {scroll.andando ? <IconoPausa /> : <IconoReproducir />}
        </Button>

        {/* ⋯ — lo del canto que no es de leer. */}
        <Popover open={abierto === 'mas'} onOpenChange={alCambiar('mas')}>
          <PopoverTrigger
            ref={botonMas}
            render={<Button variant="ghost" size="icon-lg" />}
            aria-label="Más opciones del canto"
          >
            <IconoMasOpciones />
          </PopoverTrigger>
          <PopoverContent {...propsDesplegable} align="end" className={cn(anchoDesplegable, 'gap-2 p-3')}>
            {sirvePara && (
              <>
                {sirvePara}
                <Separator className="my-1" />
              </>
            )}
            <div className="flex flex-col">
              {editarAcordesHref && (
                <Link
                  href={editarAcordesHref}
                  scroll={false}
                  className={buttonVariants({ variant: 'ghost', size: 'lg', className: 'justify-start' })}
                >
                  <IconoAcordes tamano={18} data-icon="inline-start" className="text-texto-tenue" />
                  Editar acordes
                </Link>
              )}
              {editarHref && (
                <Link href={editarHref} className={buttonVariants({ variant: 'ghost', size: 'lg', className: 'justify-start' })}>
                  <IconoEditar tamano={18} data-icon="inline-start" className="text-texto-tenue" />
                  Editar el canto
                </Link>
              )}
              {compararHref && (
                <Link href={compararHref} className={buttonVariants({ variant: 'ghost', size: 'lg', className: 'justify-start' })}>
                  <IconoCambiar tamano={18} data-icon="inline-start" className="text-texto-tenue" />
                  Comparar con otra versión
                </Link>
              )}
              {/* Imprimir (2026-12-25): la hoja impresa la arma `@media print`
                  de globals.css con lo que se ve. Se cierra el desplegable
                  antes, para que el diálogo del navegador no lo deje abierto. */}
              <Button variant="ghost" size="lg" className="justify-start" onClick={imprimir}>
                <IconoImprimir tamano={18} data-icon="inline-start" className="text-texto-tenue" />
                Imprimir
              </Button>
              <Button variant="ghost" size="lg" className="justify-start" {...reportar}>
                <IconoAlerta tamano={18} data-icon="inline-start" className="text-texto-tenue" />
                Reportar un error
              </Button>
              <Button variant="ghost" size="lg" className="justify-start" {...comentario}>
                <IconoComentario tamano={18} data-icon="inline-start" className="text-texto-tenue" />
                <span className="flex-1 text-left">Enviar comentario</span>
                <span className="text-xs font-normal text-muted-foreground">con captura</span>
              </Button>
              <Button variant="ghost" size="lg" className="justify-start" onClick={cambiarTema}>
                <span data-icon="inline-start" className="flex text-texto-tenue [&_svg]:size-[18px]">
                  <IconoTemaActual />
                </span>
                Cambiar el tema
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {siguiente && (
        <div className="mx-auto flex w-full max-w-2xl border-t border-borde">
          {anterior && (
            <Link
              href={anterior}
              className="tactil flex h-12 shrink-0 items-center gap-1.5 border-r border-borde pr-4 pl-3 text-sm font-semibold text-texto"
            >
              <IconoVolver className="shrink-0 text-texto-tenue" />
              Anterior
            </Link>
          )}
          <Link href={siguiente.href} className="tactil flex h-12 min-w-0 flex-1 items-center gap-2 px-4">
            {siguiente.titulo ? (
              <>
                <span className="shrink-0 text-sm text-texto-tenue">Siguiente</span>
                <span className="min-w-0 flex-1 truncate text-base font-semibold text-texto">
                  {siguiente.titulo}
                </span>
              </>
            ) : (
              <span className="min-w-0 flex-1 truncate text-base font-semibold text-texto">
                {cancionero ? 'Volver al cancionero' : 'Terminar la celebración'}
              </span>
            )}
            <IconoSeguir className="shrink-0 text-texto-tenue" />
          </Link>
        </div>
      )}
    </div>
  )
}
