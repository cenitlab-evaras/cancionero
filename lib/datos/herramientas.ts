import type { SesionCantoral } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import type { Herramienta } from '@/lib/motores/herramientas'
import type { Nivel } from '@/lib/motores/nivel'
import { esTesituraValida } from '@/lib/motores/ficha'
import { CUERDAS_DEL_CORO, cuerdaPorTesitura, type CuerdaDelCoro } from '@/lib/motores/cuerdas'
import type { HerramientasDelCifrado } from '@/app/componentes/cifrado'
import { miFicha } from './ficha'

export type HerramientasDeLectura = HerramientasDelCifrado & { darTono: boolean }

/**
 * Lo que las «Herramientas» que prendió esta persona cambian en un canto
 * (2026-10-17). Lo usan la ficha del canto y el canto dentro de la misa, para
 * que las dos pantallas digan lo mismo.
 *
 * La ficha solo se consulta si «Resaltar mi cuerda» está prendida: es la única
 * que necesita la tesitura.
 */
export async function herramientasDelCanto(
  sesion: SesionCantoral,
  herramientas: Herramienta[],
  cantoId: string
): Promise<HerramientasDeLectura> {
  const resaltarMiCuerda = herramientas.includes('mi_cuerda')
  const quienCanta = herramientas.includes('quien_canta')

  let miCuerda: CuerdaDelCoro | null = null
  if (resaltarMiCuerda && sesion.coroActivo) {
    const guardada = (await miFicha(sesion.coroActivo.id))?.tesitura
    const tesitura = esTesituraValida(guardada) ? guardada : null
    miCuerda = cuerdaPorTesitura(tesitura, [...CUERDAS_DEL_CORO]) as CuerdaDelCoro | null
  }

  return {
    latina: herramientas.includes('notacion_latina'),
    quienCanta,
    resaltarMiCuerda,
    miCuerda,
    marcar: quienCanta && puede(sesion.sujeto, 'editar_canto') ? { cantoId } : null,
    darTono: herramientas.includes('dar_tono'),
  }
}

/**
 * Lo mismo que arriba, recortado por nivel (2026-12-05): la lectura del canto y
 * la ejecución de la misa comparten una sola regla de profundidad.
 *
 * Fácil apaga todas las herramientas; Media deja las de lectura y apaga el
 * marcado de quién canta, que es escribir el canto; Alta conserva todo.
 */
export function herramientasDeLectura(
  herramientas: HerramientasDeLectura,
  nivel: Nivel
): HerramientasDeLectura {
  if (nivel === 'facil') {
    return {
      ...herramientas,
      latina: false,
      quienCanta: false,
      resaltarMiCuerda: false,
      miCuerda: null,
      marcar: null,
      darTono: false,
    }
  }
  return { ...herramientas, marcar: nivel === 'alta' ? herramientas.marcar : null }
}
