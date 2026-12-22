'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { olvidarMisas } from '@/lib/sin-conexion-almacen'
import { IconoSalir } from './iconos'

/**
 * Salir de ESTE teléfono.
 *
 * `scope: 'local'` a propósito: el `signOut()` por defecto es global y cerraba
 * la sesión en todos los dispositivos de la persona —el computador del ensayo,
 * la tableta del atril— por haber tocado «Salir» en el teléfono.
 *
 * Vive en «Más» y no en la cabecera: estaba a un toque en plena misa.
 */
export default function BotonSalir({
  texto = 'Salir de este teléfono',
  className = '',
}: {
  /** En Perfil (Escenario) se llama «Cerrar sesión». */
  texto?: string
  className?: string
} = {}) {
  const router = useRouter()
  const [saliendo, setSaliendo] = useState(false)

  async function salir() {
    setSaliendo(true)
    // Las misas guardadas para leer sin señal no se quedan en el teléfono.
    olvidarMisas()
    const supabase = createClient()
    await supabase.auth.signOut({ scope: 'local' })
    router.replace('/entrar')
    router.refresh()
  }

  // En «Más» y en la espera se usa la apariencia de siempre; Perfil (Escenario)
  // pasa su propia fila destructiva con `className`.
  const base = 'tactil flex w-full items-center gap-4 text-left disabled:opacity-40'
  const look =
    className ||
    'rounded-lg px-3 text-texto-tenue transition-colors hover:bg-superficie hover:text-texto'

  return (
    <button type="button" onClick={salir} disabled={saliendo} className={`${base} ${look}`}>
      <IconoSalir />
      <span className="flex-1">{saliendo ? 'Saliendo…' : texto}</span>
    </button>
  )
}
