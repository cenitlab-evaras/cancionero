import { describe, expect, it } from 'vitest'
import { soloLetra } from './letra'

describe('soloLetra', () => {
  it('quita acordes y directivas, conserva una línea en blanco entre estrofas', () => {
    expect(soloLetra('{title: Abre}\n[E]Abre tu [F#m]jardín,\n\n[A]ven')).toBe('Abre tu jardín,\n\nven')
  })
  it('tres o más líneas en blanco quedan en una', () => {
    expect(soloLetra('a\n\n\n\nb')).toBe('a\n\nb')
  })
  it('una línea que solo tenía acordes desaparece', () => {
    expect(soloLetra('[C] [G]\nhola')).toBe('hola')
  })
  it('junta espacios dobles y recorta los extremos', () => {
    expect(soloLetra('  \n[C]Señor  [G]ten   piedad  \n\n')).toBe('Señor ten piedad')
  })
  it('es idempotente', () => {
    const una = soloLetra('{c: Coro}\n[D]Aleluya,\n\n\n[A]aleluya')
    expect(soloLetra(una)).toBe(una)
  })
  it('texto vacío o solo acordes da vacío', () => {
    expect(soloLetra('')).toBe('')
    expect(soloLetra('[C]\n{title: x}')).toBe('')
  })
})
