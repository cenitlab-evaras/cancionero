/**
 * Un parámetro de plantilla de WhatsApp listo para Meta (spec
 * 2026-12-20-qr-bot-solicitudes §2, aviso al dueño).
 *
 * Meta rechaza parámetros con saltos de línea, tabs o más de 4 espacios
 * seguidos: todo blanco se colapsa a un espacio. Y se acota el largo para que
 * una respuesta larga no infle el aviso: corta con «…» por puntos de código
 * (nunca parte un emoji).
 */
export const LARGO_PARAMETRO = 60

export function parametroPlantilla(texto: string, max: number = LARGO_PARAMETRO): string {
  const limpio = texto.replace(/\s+/g, ' ').trim()
  const letras = Array.from(limpio)
  if (letras.length <= max) return limpio
  return `${letras.slice(0, max - 1).join('').trimEnd()}…`
}
