/**
 * Las ideas de «¿Qué quieres ver?» (widgets de Hoy).
 *
 * Motor PURO. El dueño (2026-12-25): solo 3 a la vista y «Más ideas» despliega
 * el resto, para que «Armar» quede sin desplazarse en un teléfono de 360 px.
 * Las 3 dependen de quién mira: quien arma las celebraciones empieza por lo de
 * la próxima; el resto del coro, por lo que lee y lo que guardó.
 */

/** El catálogo completo, en el orden en que se despliega «Más ideas». */
export const IDEAS_WIDGET: readonly string[] = [
  'las lecturas de hoy',
  'los cantos de la próxima celebración',
  'anotarme a las celebraciones',
  'cantos para matrimonio',
  'mis favoritas',
  'las 5 más cantadas en la comunión',
  'próximas celebraciones',
  'cantos que hace tiempo no cantamos',
  // 2026-12-25 · la IA no muestra: crea el borrador de un cancionero personal.
  'armar un cancionero para un cumpleaños',
]

const PRIMERAS_DEL_QUE_DIRIGE = ['los cantos de la próxima celebración', 'próximas celebraciones', 'las lecturas de hoy']
const PRIMERAS_DEL_CORO = ['las lecturas de hoy', 'mis favoritas', 'los cantos de la próxima celebración']

/**
 * Las 3 ideas visibles y el resto (en el orden del catálogo, sin repetir).
 * `dirige`: si quien mira puede armar celebraciones (`puede(…, 'editar_misa')`).
 */
export function ideasDelWidget(dirige: boolean): { visibles: string[]; resto: string[] } {
  const visibles = dirige ? PRIMERAS_DEL_QUE_DIRIGE : PRIMERAS_DEL_CORO
  return {
    visibles: [...visibles],
    resto: IDEAS_WIDGET.filter((idea) => !visibles.includes(idea)),
  }
}
