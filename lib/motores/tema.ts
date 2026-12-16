/**
 * El tema de la app (2026-10-17, a pedido del dueño): oscuro, el de siempre, o
 * claro. Se guarda en una cookie para que el servidor pinte la página ya en el
 * tema elegido, sin un destello del otro al cargar. Sin cookie, oscuro.
 *
 * 2026-11-25 · tercer tema, «alto» contraste, para quien lee con poca luz o
 * poca vista: fondo negro puro, texto blanco y bordes más fuertes.
 *
 * 2026-12-16 · la dirección Escenario renombra los temas en la interfaz
 * (`NOMBRES_TEMA`) y pinta el oscuro con el negro café de la maqueta.
 */
export const COOKIE_TEMA = 'cantoral_tema'

export const TEMAS = ['oscuro', 'claro', 'alto'] as const
export type Tema = (typeof TEMAS)[number]

/** Cómo se nombra cada tema donde la persona lo lee (Perfil). */
export const NOMBRES_TEMA: Record<Tema, string> = {
  oscuro: 'Oscuro cálido',
  claro: 'Claro papel',
  alto: 'Alto contraste',
}

/** El color de la barra del navegador: el `--color-fondo` de cada tema. */
export const COLOR_BARRA: Record<Tema, string> = {
  oscuro: '#0b0a08',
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
