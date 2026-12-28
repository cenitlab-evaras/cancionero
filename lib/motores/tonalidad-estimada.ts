/**
 * La tonalidad de un canto cuando la fuente no la declara.
 *
 * Motor PURO: sin base, sin red, sin reloj.
 *
 * Lo usa el importador de archivos (`supabase/importar/desde-archivo.ts`) para
 * llenar `tonalidad_original` cuando el borrador no la trae. Antes se tomaba el
 * primer acorde tal cual, y un canto en Mi que arranca con un La9 de color
 * quedaba declarado «A9»: una tonalidad nunca lleva extensiones, y el primer
 * acorde no siempre es la tónica.
 *
 * Cómo estima, para cada una de las 24 tonalidades (12 mayores, 12 menores):
 * - +1 por cada acorde del canto que pertenece a la tonalidad (sus tríadas
 *   diatónicas; en menor también la dominante mayor, que es lo usual);
 * - +½ por cada vez que suena la tónica (más pesaría a favor de la dominante,
 *   que en estos cantos se repite tanto o más que la tónica);
 * - los acordes de la PRIMERA ESTROFA valen doble: es donde se fija la
 *   tonalidad, y muchos cantos modulan después (empiezan en Do y terminan en
 *   Sol). «Tonalidad original» es la del comienzo;
 * - +4 si el canto empieza en la tónica y +2 si termina en ella.
 * Gana la de más puntos; en empate, la del primer acorde.
 *
 * Pesos medidos el 2026-12-27 contra 109 cantos de Misión País con la
 * tonalidad decidida a mano: acierta 96 (el primer acorde acertaba 79).
 *
 * Es una ESTIMACIÓN y se trata como tal: si el borrador declara la tonalidad,
 * manda lo declarado. Las extensiones se quitan con `acordeBasico`.
 */
import { acordeBasico } from './acorde-basico.ts'

/** Salida en sostenidos, como `transponer`: la notación del PRD. */
const CROMATICA = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const INDICE: Record<string, number> = {
  C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, F: 5, 'E#': 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11,
}

type Triada = { raiz: number; menor: boolean }

/** Grados de cada modo: [semitonos desde la tónica, ¿menor?]. */
const GRADOS_MAYOR: [number, boolean][] = [[0, false], [2, true], [4, true], [5, false], [7, false], [9, true]]
const GRADOS_MENOR: [number, boolean][] = [[0, true], [3, false], [5, true], [7, true], [7, false], [8, false], [10, false]]

function triada(acorde: string): Triada | null {
  const basico = acordeBasico(acorde)
  const m = /^([A-G](?:#|b)?)(m?)/.exec(basico)
  if (!m || INDICE[m[1]] === undefined) return null
  return { raiz: INDICE[m[1]], menor: m[2] === 'm' }
}

function igual(a: Triada, b: Triada): boolean {
  return a.raiz === b.raiz && a.menor === b.menor
}

/** `E`, `C#m`… o `null` si el canto no trae ningún acorde reconocible. */
export function tonalidadEstimada(cifrado: string): string | null {
  const acordes: { t: Triada; peso: number }[] = []
  cifrado.split(/\n\s*\n/).forEach((estrofa, i) => {
    for (const m of estrofa.matchAll(/\[([^\]\n]+)\]/g)) {
      const t = triada(m[1].trim())
      if (t) acordes.push({ t, peso: i === 0 ? 2 : 1 })
    }
  })
  if (acordes.length === 0) return null

  const primera = acordes[0].t
  const ultima = acordes[acordes.length - 1].t

  let mejor: { tonica: Triada; puntos: number } | null = null
  for (let raiz = 0; raiz < 12; raiz++) {
    for (const menor of [false, true]) {
      const tonica = { raiz, menor }
      const grados = (menor ? GRADOS_MENOR : GRADOS_MAYOR).map(
        ([s, m]): Triada => ({ raiz: (raiz + s) % 12, menor: m })
      )
      let puntos = 0
      for (const { t, peso } of acordes) {
        if (grados.some((g) => igual(g, t))) puntos += peso
        if (igual(t, tonica)) puntos += peso / 2
      }
      if (igual(primera, tonica)) puntos += 4
      if (igual(ultima, tonica)) puntos += 2

      const empataConPrimera = mejor && puntos === mejor.puntos && igual(tonica, primera)
      if (!mejor || puntos > mejor.puntos || empataConPrimera) mejor = { tonica, puntos }
    }
  }

  const { raiz, menor } = mejor!.tonica
  return CROMATICA[raiz] + (menor ? 'm' : '')
}
