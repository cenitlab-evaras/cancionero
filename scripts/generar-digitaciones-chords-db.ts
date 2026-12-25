/**
 * Genera `lib/motores/digitaciones-chords-db.json` desde el `lib/guitar.json`
 * de chords-db (https://github.com/tombatossals/chords-db, MIT, © 2016 David
 * Rubert; el aviso completo está en `lib/motores/digitaciones-chords-db.LICENSE`).
 *
 * No es una dependencia npm: el dato se versiona convertido, se revisa en el
 * diff y la app no baja nada en tiempo de ejecución. Para regenerarlo:
 *
 *   curl -sLo /tmp/guitar.json \
 *     https://raw.githubusercontent.com/tombatossals/chords-db/df06fa7b425cf5fd29485ff6591236b3557e3fac/lib/guitar.json
 *   node scripts/generar-digitaciones-chords-db.ts /tmp/guitar.json
 *
 * (sha256 de ese guitar.json: cfe43996…22699974). Qué hace con el dato:
 *
 * 1. Trastes ABSOLUTOS y una sola cejilla por posición (`convertirPosicion`,
 *    probado en `lib/motores/chords-db.test.ts`).
 * 2. Descarta las posiciones repetidas dentro de un mismo acorde.
 * 3. Descarta las familias que no están en las doce claves (p. ej. `7/G`, que
 *    solo existe en C, y `sus2sus4`, que falta en Ab). Si se quedaran, un
 *    acorde ganaría o perdería su diagrama al transponer, y eso es justo lo
 *    que la decisión del bajo quiere evitar (ver `buscar-digitacion.ts`).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  convertirPosicion,
  indiceDeNota,
  type DigitacionConvertida,
  type PosicionChordsDb,
} from '../lib/motores/chords-db.ts'

type GuitarJson = {
  chords: Record<string, { key: string; suffix: string; positions: PosicionChordsDb[] }[]>
}

const ruta = process.argv[2]
if (!ruta) {
  console.error('Uso: node scripts/generar-digitaciones-chords-db.ts <ruta a guitar.json>')
  process.exit(1)
}

const guitar = JSON.parse(readFileSync(ruta, 'utf8')) as GuitarJson

/** `m/G` sobre A → `m/+10`: el sufijo sin la nota del bajo, en intervalo. */
function familia(clave: string, sufijo: string): string {
  const barra = sufijo.indexOf('/')
  if (barra < 0) return sufijo
  const bajo = indiceDeNota(sufijo.slice(barra + 1))
  const raiz = indiceDeNota(clave)
  if (bajo === null || raiz === null) throw new Error(`Bajo ilegible: ${clave}${sufijo}`)
  return `${sufijo.slice(0, barra)}/+${(bajo - raiz + 12) % 12}`
}

const clavesPorFamilia = new Map<string, Set<string>>()
for (const acordes of Object.values(guitar.chords)) {
  for (const { key, suffix } of acordes) {
    const f = familia(key, suffix)
    clavesPorFamilia.set(f, (clavesPorFamilia.get(f) ?? new Set()).add(key))
  }
}
const descartadas = [...clavesPorFamilia].filter(([, claves]) => claves.size < 12).map(([f]) => f)

const acordes: Record<string, Record<string, DigitacionConvertida[]>> = {}
let posiciones = 0
for (const lista of Object.values(guitar.chords)) {
  for (const { key, suffix, positions } of lista) {
    if (descartadas.includes(familia(key, suffix))) continue
    const vistas = new Set<string>()
    const convertidas: DigitacionConvertida[] = []
    for (const p of positions) {
      const d = convertirPosicion(p)
      if (vistas.has(d.cuerdas)) continue
      vistas.add(d.cuerdas)
      convertidas.push(d)
    }
    ;(acordes[key] ??= {})[suffix] = convertidas
    posiciones += convertidas.length
  }
}

// Una línea por acorde: el diff de una regeneración se lee acorde por acorde.
const cuerpo = Object.entries(acordes)
  .map(
    ([clave, sufijos]) =>
      `    ${JSON.stringify(clave)}: {\n` +
      Object.entries(sufijos)
        .map(([s, ps]) => `      ${JSON.stringify(s)}: ${JSON.stringify(ps)}`)
        .join(',\n') +
      '\n    }'
  )
  .join(',\n')

const salida =
  '{\n' +
  `  "fuente": "chords-db de tombatossals, lib/guitar.json (commit df06fa7). MIT, Copyright (c) 2016 David Rubert: ver digitaciones-chords-db.LICENSE. Generado por scripts/generar-digitaciones-chords-db.ts; no editar a mano.",\n` +
  '  "acordes": {\n' +
  cuerpo +
  '\n  }\n}\n'

const destino = fileURLToPath(new URL('../lib/motores/digitaciones-chords-db.json', import.meta.url))
writeFileSync(destino, salida)
console.log(
  `${Object.keys(acordes).length} claves · ${posiciones} posiciones · familias descartadas: ${descartadas.join(', ') || 'ninguna'}`
)
