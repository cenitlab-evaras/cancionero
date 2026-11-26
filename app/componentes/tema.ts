/**
 * El tema de la app (2026-10-17, a pedido del dueño): oscuro, el de siempre, o
 * claro. Se guarda en una cookie para que el servidor pinte la página ya en el
 * tema elegido, sin un destello del otro al cargar. Sin cookie, oscuro.
 *
 * 2026-11-25 · tercer tema, «alto» contraste, para quien lee con poca luz o
 * poca vista: fondo negro puro, texto blanco y bordes más fuertes. Se eligió
 * como un tema más y no como un interruptor aparte para que no compita con el
 * tamaño de letra dentro del modo simple.
 */
export const COOKIE_TEMA = 'cantoral_tema'

export const TEMAS = ['oscuro', 'claro', 'alto'] as const
export type Tema = (typeof TEMAS)[number]

/** El color de la barra del navegador: el `--color-fondo` de cada tema. */
export const COLOR_BARRA: Record<Tema, string> = {
  oscuro: '#15110d',
  claro: '#faf6ee',
  alto: '#000000',
}

export function esTema(valor: unknown): valor is Tema {
  return valor === 'oscuro' || valor === 'claro' || valor === 'alto'
}

/**
 * El siguiente tema de la rueda: Noche → Papel → Alto → Noche.
 *
 * La lista `TEMAS` es la única fuente del orden. Un valor desconocido —una
 * cookie vieja o editada— entra por Noche en vez de romper el botón.
 */
export function siguienteTema(actual: Tema): Tema {
  const i = TEMAS.indexOf(actual)
  return TEMAS[(i + 1) % TEMAS.length]
}
