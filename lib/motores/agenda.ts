/**
 * Las misas del coro, agrupadas por lo que el director pregunta el domingo.
 *
 * Función PURA, y `hoy` entra por parámetro como en el resto de los motores:
 * el día lo decide `fechaEnZona`, no el reloj del servidor.
 *
 * POR QUÉ EXISTE:
 *   La lista venía por fecha descendente y sin distinguir nada. La misa del 20
 *   de septiembre —que todavía no ocurrió— se veía igual que la del 3 de mayo,
 *   y encabezaba la lista sólo por ser la más lejana en el futuro. Para saber
 *   cuál es la próxima había que leer seis fechas y compararlas de memoria,
 *   justo la pregunta que se hace al abrir esta pantalla.
 *
 * QUÉ CUENTA COMO OCURRIDO:
 *   Fecha declarada y no futura — el MISMO criterio que el historial (§17). Si
 *   acá dijéramos otra cosa, el mismo domingo aparecería como cantado en una
 *   pantalla y como pendiente en la otra.
 */

export type ConFecha = { fecha: string | null }

export type Agenda<T> = {
  /** Todavía no ocurrieron. Ascendente: la más próxima primero. */
  proximas: T[]
  /** Ya ocurrieron. Descendente: la más reciente primero. */
  pasadas: T[]
  /** Listas de trabajo, no misas: ni ocurrieron ni están agendadas. */
  sinFecha: T[]
}

export function agruparMisas<T extends ConFecha>(lista: T[], hoy: string): Agenda<T> {
  const proximas: T[] = []
  const pasadas: T[] = []
  const sinFecha: T[] = []

  for (const c of lista) {
    if (!c.fecha) sinFecha.push(c)
    else if (c.fecha > hoy) proximas.push(c)
    else pasadas.push(c)
  }

  // Las fechas son `YYYY-MM-DD`, así que se ordenan como texto sin construir
  // un Date — que volvería a meter la zona horaria en el medio.
  proximas.sort((a, b) => (a.fecha! < b.fecha! ? -1 : 1))
  pasadas.sort((a, b) => (a.fecha! > b.fecha! ? -1 : 1))

  return { proximas, pasadas, sinFecha }
}

/**
 * La agenda de la pantalla Misas (2026-12-20): como `agruparMisas`, pero la
 * misa de HOY va primera entre las próximas.
 *
 * El día de la misa, la lista la mostraba en «Ya celebradas» mientras Hoy decía
 * «1 misa por delante». La pantalla contesta la pregunta de Inicio —qué toca
 * preparar—, no la del historial; el historial sigue usando `agruparMisas`.
 */
export function agendaDeLaLista<T extends ConFecha>(lista: T[], hoy: string): Agenda<T> {
  const { proximas, pasadas, sinFecha } = agruparMisas(lista, hoy)
  const deHoy = pasadas.filter((c) => c.fecha === hoy)
  return {
    proximas: [...deHoy, ...proximas],
    pasadas: pasadas.filter((c) => c.fecha !== hoy),
    sinFecha,
  }
}

/**
 * La misa que muestra Inicio: la de HOY si hay, si no la más próxima.
 *
 * No reemplaza a `agruparMisas`: ahí la de hoy cuenta como ocurrida, porque es
 * el criterio del historial y tiene que seguir siéndolo. Inicio contesta otra
 * pregunta —«qué cantamos ahora»—, y el domingo a las 11:50 la respuesta es la
 * misa de las 12, no la del domingo siguiente.
 *
 * Una lista sin fecha no es «la próxima misa»: es trabajo del director.
 */
export function misaDeInicio<T extends ConFecha>(lista: T[], hoy: string): T | null {
  const deHoy = lista.find((c) => c.fecha === hoy)
  if (deHoy) return deHoy
  return agruparMisas(lista, hoy).proximas[0] ?? null
}

/**
 * La misa de «Mi misa» (2026-11-25).
 *
 * El dueño decidió que no sea siempre la próxima del coro sino **la misa a la
 * que va**: la próxima inscrita con fecha de hoy en adelante, la más cercana si
 * hay varias. Si no se inscribió a ninguna —o la suya ya pasó—, cae en la
 * próxima del coro, que es el mismo criterio de `misaDeInicio`. Se calcula al
 * leer: una inscripción vieja nunca deja la pantalla clavada en el pasado.
 */
export function elegirMisaDeMiembro<T extends { id: string; fecha: string | null }>(
  todas: T[],
  inscritas: string[],
  hoy: string
): T | null {
  const voy = new Set(inscritas)
  const proximaInscrita = todas
    .filter((m) => m.fecha !== null && m.fecha >= hoy && voy.has(m.id))
    .sort((a, b) => (a.fecha! < b.fecha! ? -1 : 1))[0]
  return proximaInscrita ?? misaDeInicio(todas, hoy)
}
