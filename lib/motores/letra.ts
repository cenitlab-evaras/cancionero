/**
 * La letra sola de un cifrado ChordPro (cancioneros personales, 2026-12-25).
 *
 * Para el enlace público de un cancionero: nunca acordes ni directivas. La
 * misma regla vive en SQL (`letra_de_cifrado`, migración de cancioneros), que
 * es la garantía; esta es la defensa extra en la página. Motor PURO.
 */

/** Quita `[acordes]` y las líneas que son solo `{directivas}`; deja a lo más una línea en blanco entre estrofas. */
export function soloLetra(chordpro: string): string {
  const lineas = chordpro
    .replace(/\r/g, '')
    .split('\n')
    .filter((l) => !/^\s*\{[^}]*\}\s*$/.test(l))
    .map((l) => l.replace(/\[[^\]]*\]/g, '').replace(/[ \t]+/g, ' ').trim())
  return lineas
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
