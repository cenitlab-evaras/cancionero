/**
 * Auto scroll — H4, RF-21 del funcional.
 *
 * Motor PURO: el tiempo entra como parámetro (`dtMs`), no lo lee de ningún
 * reloj. Así el avance se prueba sin levantar un navegador ni esperar segundos.
 */

export const VELOCIDAD_MIN = 1
export const VELOCIDAD_MAX = 10
/** El medio del control (2026-12-25: el dueño espera «al medio, velocidad media»). */
export const VELOCIDAD_POR_DEFECTO = 6

/**
 * Píxeles por segundo en el nivel más lento y en el más rápido. Recalibrado el
 * 2026-12-25 (antes 6–70: «en lo más lento y aun así era rápido»): una canción
 * de ~2 000 px en el teléfono dura 3–4 minutos, así que leer anda en ~8 px/s.
 */
const PX_MIN = 2
const PX_MAX = 30

/**
 * Un cuadro nunca avanza más de lo que avanzaría en este tiempo. Si la pestaña
 * queda en segundo plano, el navegador entrega un cuadro con un `dt` enorme y
 * sin tope la página saltaría cientos de píxeles de golpe al volver.
 */
const DT_MAXIMO_MS = 1000

/**
 * Velocidad en píxeles por segundo para un nivel del control.
 * Geométrica entre los extremos (2026-12-25; antes lineal): cada paso multiplica
 * por lo mismo, así el ajuste es fino abajo —donde se lee— y no se gastan
 * cinco pasos en velocidades que nadie usa. Niveles: 2 · 2,7 · 3,6 · 5 · 6,7 ·
 * 9 · 12 · 16 · 22 · 30 px/s.
 */
export function pixelesPorSegundo(nivel: number): number {
  const n = Math.min(VELOCIDAD_MAX, Math.max(VELOCIDAD_MIN, nivel))
  const proporcion = (n - VELOCIDAD_MIN) / (VELOCIDAD_MAX - VELOCIDAD_MIN)
  return PX_MIN * Math.pow(PX_MAX / PX_MIN, proporcion)
}

/**
 * Cuánto desplazar en este cuadro, arrastrando la fracción sobrante.
 *
 * El scroll del navegador trabaja en píxeles enteros. A velocidades lentas,
 * cada cuadro pide una fracción de píxel; si se redondeara cuadro a cuadro, el
 * avance se vería a tirones o directamente no avanzaría. Por eso el resto se
 * devuelve y vuelve a entrar en el cuadro siguiente.
 */
export function avanzar(
  resto: number,
  pxPorSegundo: number,
  dtMs: number
): { avance: number; resto: number } {
  const dt = Math.min(Math.max(dtMs, 0), DT_MAXIMO_MS)
  const total = resto + (pxPorSegundo * dt) / 1000
  const avance = Math.floor(total)
  return { avance, resto: total - avance }
}
