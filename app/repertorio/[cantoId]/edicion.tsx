'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { Button } from '@/components/ui/button'
import {
  aChordPro,
  cambiosDe,
  modeloDeCifrado,
  tocadosDe,
  type ModeloEdicion,
} from '@/lib/motores/editar-acordes'
import { guardarAcordesEditados } from './acciones'

/**
 * El estado del modo «Editar acordes»
 * (docs/superpowers/specs/2026-12-25-editar-acordes-design.md).
 *
 * Vive en el LAYOUT de la ficha, no en la página, a propósito: el modo está en
 * la URL (`?editar=1`), así que «atrás» primero quita el parámetro y la página
 * vuelve a la lectura. Los layouts no se desmontan al navegar dentro de la
 * misma ficha, así que los cambios sin guardar siguen acá y la lectura muestra
 * el aviso «Tienes n cambios sin guardar» en vez de perderlos. Recargar o
 * cerrar la pestaña sí los pierde (aceptado en el diseño: sin diálogos del
 * navegador).
 *
 * El modelo y la aritmética son del motor puro `editar-acordes.ts`; acá solo
 * quedan la pila de deshacer, la selección y la llamada a la action.
 */

export type Seleccion = { tipo: 'acorde'; id: number } | { tipo: 'linea'; linea: number } | null

type SesionEdicion = {
  cantoId: string
  /** El cifrado guardado sobre el que se empezó a editar. */
  base: string
  original: ModeloEdicion
  modelo: ModeloEdicion
  pila: ModeloEdicion[]
  seleccion: Seleccion
}

type Estado = {
  sesion: SesionEdicion | null
  cambios: number
  guardando: boolean
  error: string | null
  iniciar: (cantoId: string, base: string) => void
  aplicar: (nuevo: ModeloEdicion, seleccion?: Seleccion) => void
  seleccionar: (s: Seleccion) => void
  deshacer: () => void
  descartar: () => void
  guardar: () => Promise<boolean>
}

const ContextoEdicion = createContext<Estado | null>(null)

export function ProveedorEdicion({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<SesionEdicion | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // La sesión vigente para `guardar`, sin rehacer el callback en cada movimiento.
  const actual = useRef<SesionEdicion | null>(null)
  useEffect(() => {
    actual.current = sesion
  }, [sesion])

  const iniciar = useCallback((cantoId: string, base: string) => {
    setSesion((s) => {
      // Si ya se estaba editando este canto (se volvió con cambios), se sigue.
      if (s && s.cantoId === cantoId) return s
      const original = modeloDeCifrado(base)
      return { cantoId, base, original, modelo: original, pila: [], seleccion: null }
    })
    setError(null)
  }, [])

  const aplicar = useCallback((nuevo: ModeloEdicion, seleccion?: Seleccion) => {
    setSesion((s) => {
      if (!s) return s
      if (nuevo === s.modelo) return seleccion === undefined ? s : { ...s, seleccion }
      return {
        ...s,
        modelo: nuevo,
        pila: [...s.pila, s.modelo],
        seleccion: seleccion === undefined ? s.seleccion : seleccion,
      }
    })
    setError(null)
  }, [])

  const seleccionar = useCallback((seleccion: Seleccion) => {
    setSesion((s) => (s ? { ...s, seleccion } : s))
  }, [])

  const deshacer = useCallback(() => {
    setSesion((s) => {
      if (!s || s.pila.length === 0) return s
      return { ...s, modelo: s.pila[s.pila.length - 1], pila: s.pila.slice(0, -1) }
    })
    setError(null)
  }, [])

  const descartar = useCallback(() => {
    setSesion(null)
    setError(null)
  }, [])

  const guardar = useCallback(async () => {
    const s = actual.current
    if (!s) return false
    setGuardando(true)
    setError(null)
    try {
      const r = await guardarAcordesEditados({
        cantoId: s.cantoId,
        base: s.base,
        cifrado: aChordPro(s.modelo),
        tocados: tocadosDe(s.original, s.modelo),
      })
      if (!r.ok) {
        setError(r.error)
        return false
      }
      return true
    } catch {
      setError('No pudimos guardar los cambios. Revisa tu conexión.')
      return false
    } finally {
      setGuardando(false)
    }
  }, [])

  const cambios = sesion ? cambiosDe(sesion.original, sesion.modelo) : 0

  const valor = useMemo(
    () => ({ sesion, cambios, guardando, error, iniciar, aplicar, seleccionar, deshacer, descartar, guardar }),
    [sesion, cambios, guardando, error, iniciar, aplicar, seleccionar, deshacer, descartar, guardar]
  )

  return <ContextoEdicion.Provider value={valor}>{children}</ContextoEdicion.Provider>
}

export function useEdicion() {
  const ctx = useContext(ContextoEdicion)
  if (!ctx) throw new Error('Falta <ProveedorEdicion> más arriba en el árbol.')
  return ctx
}

export function textoCambios(n: number) {
  return n === 1 ? '1 cambio' : `${n} cambios`
}

/**
 * La lectura con cambios sin guardar de este canto (se salió del modo con
 * «atrás» o con el ←): el aviso en la página, sin diálogo del navegador.
 */
export function AvisoCambiosSinGuardar({ cantoId, editarHref }: { cantoId: string; editarHref: string }) {
  const { sesion, cambios, guardando, error, guardar, descartar } = useEdicion()
  const router = useRouter()
  if (!sesion || sesion.cantoId !== cantoId || cambios === 0) return null

  return (
    <div
      id="aviso-cambios-sin-guardar"
      role="alert"
      tabIndex={-1}
      className="border-t border-borde-fuerte bg-superficie outline-none focus-visible:ring-2 focus-visible:ring-texto focus-visible:ring-inset"
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-2 px-4 py-3">
        <p className="text-sm font-semibold text-texto">Tienes {textoCambios(cambios)} sin guardar</p>
        {error && <p className="text-sm text-peligro">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button
            size="lg"
            disabled={guardando}
            onClick={async () => {
              if (await guardar()) {
                descartar()
                router.refresh()
              }
            }}
          >
            {guardando ? 'Guardando…' : 'Guardar'}
          </Button>
          <Button variant="outline" size="lg" disabled={guardando} onClick={descartar}>
            Descartar
          </Button>
          <Link href={editarHref} className="tactil inline-flex items-center px-2 text-sm text-texto-tenue underline underline-offset-2">
            Seguir editando
          </Link>
        </div>
      </div>
    </div>
  )
}

/**
 * Un enlace propio de la ficha (el ← de la cinta) que no se va si quedan
 * cambios sin guardar: lleva al aviso y deja decidir.
 */
export function EnlaceProtegido({
  cantoId,
  ...props
}: ComponentProps<typeof Link> & { cantoId: string }) {
  const { sesion, cambios } = useEdicion()
  return (
    <Link
      {...props}
      onClick={(e) => {
        if (sesion?.cantoId === cantoId && cambios > 0) {
          e.preventDefault()
          const aviso = document.getElementById('aviso-cambios-sin-guardar')
          aviso?.focus()
          return
        }
        props.onClick?.(e)
      }}
    />
  )
}
