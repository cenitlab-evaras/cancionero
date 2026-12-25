/**
 * Acordes básicos — docs/superpowers/specs/2026-12-25-acordes-basicos-design.md
 *
 * Motor PURO: sin base, sin red, sin reloj.
 *
 * Como la transposición, se aplica al leer: el cifrado guardado no cambia
 * nunca. Va DESPUÉS de transponer, para que el básico quede en el tono que la
 * persona eligió: `basico(transponer(cifrado, n))`, y los diagramas salen de
 * ese mismo resultado.
 *
 * Reglas:
 * - se quitan extensiones y agregados (`7M`/`maj7`, `9`, `11`, `13`, `sus2`,
 *   `sus4`, `add9`, `6`…) y el bajo (`D/F#` → `D`);
 * - se quedan las séptimas simples: `G7`, `Am7`, `E7`;
 * - disminuidos pasan a menor (`Bdim`, `B°`, `Bm7b5`, `Bø` → `Bm`) y
 *   aumentados a mayor (`Caug`, `C+` → `C`);
 * - lo que no empieza con una nota reconocible se deja igual (mismo criterio
 *   que `transponerAcorde`).
 */

/** Nota (con alteración) + lo que venga después. Igual que en `transponer`. */
const NOTA = /^([A-G](?:#|b)?)(.*)$/

/** Todo lo que esté entre corchetes, esté donde esté. Igual que en `transponer`. */
const ACORDE_EN_CIFRADO = /\[([^\]\n]+)\]/g

function esDisminuido(sufijo: string): boolean {
  return sufijo.startsWith('dim') || sufijo.startsWith('°') || sufijo.startsWith('ø')
}

/** `m`, `min`, `m7b5`… pero no `maj7`. */
function esMenor(sufijo: string): boolean {
  return sufijo.startsWith('m') && !sufijo.startsWith('maj')
}

/** Simplifica un acorde suelto: `C#sus4/G#` → `C#`, `F#m7b5` → `F#m`, `Am7` → `Am7`. */
export function acordeBasico(acorde: string): string {
  if (acorde === '') return ''

  const cuerpo = acorde.split('/')[0]
  const m = NOTA.exec(cuerpo)
  if (!m) return acorde

  const [, raiz, sufijo] = m

  if (esDisminuido(sufijo)) return `${raiz}m`

  if (esMenor(sufijo)) {
    const resto = sufijo.replace(/^(min|m)/, '')
    return resto === '7' ? `${raiz}m7` : `${raiz}m`
  }

  return sufijo === '7' ? `${raiz}7` : raiz
}

/** Simplifica todos los acordes del cifrado. La letra no se toca. */
export function basico(cifrado: string): string {
  return cifrado.replace(ACORDE_EN_CIFRADO, (_, acorde: string) => `[${acordeBasico(acorde)}]`)
}
