/**
 * El nombre de la app (spec 2026-12-23-cantacenit-marca). Dentro de la app
 * manda el coro (su logo y su nombre en la cabecera); este es el nombre bajo el
 * ícono del teléfono, en la apertura y en el título de cada pestaña.
 */
export const NOMBRE_APP = 'CantaCenit'

/** El título de la pestaña de una pantalla: «Misas · CantaCenit». */
export const tituloDe = (pantalla: string) => `${pantalla} · ${NOMBRE_APP}`
