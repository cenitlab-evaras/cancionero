import { describe, expect, test } from 'vitest'
import { volverDeLectura } from './volver'

describe('volverDeLectura', () => {
  test('vuelve a favoritas con su nombre', () => {
    expect(volverDeLectura('favoritas', 'alta', 'miembro')).toEqual({
      href: '/favoritas',
      etiqueta: 'Volver a tus favoritas',
    })
  })

  test('vuelve a cada origen conocido', () => {
    expect(volverDeLectura('misas', 'alta', 'miembro')).toEqual({
      href: '/misas',
      etiqueta: 'Volver a las misas',
    })
    expect(volverDeLectura('historial', 'alta', 'miembro')).toEqual({
      href: '/historial',
      etiqueta: 'Volver al historial',
    })
    expect(volverDeLectura('sugerencias', 'alta', 'miembro')).toEqual({
      href: '/sugerencias',
      etiqueta: 'Volver a sugerencias',
    })
  })

  test('en Fácil, un miembro sin origen vuelve a Mi misa', () => {
    expect(volverDeLectura(undefined, 'facil', 'miembro')).toEqual({
      href: '/',
      etiqueta: 'Volver a Mi celebración',
    })
  })

  test('en Fácil, un director sin origen vuelve a Hoy', () => {
    expect(volverDeLectura(undefined, 'facil', 'director')).toEqual({
      href: '/',
      etiqueta: 'Volver a Hoy',
    })
  })

  test('en Media y Alta, sin origen, vuelve a las canciones', () => {
    expect(volverDeLectura(undefined, 'media', 'miembro')).toEqual({
      href: '/repertorio',
      etiqueta: 'Volver a las canciones',
    })
    expect(volverDeLectura(undefined, 'alta', 'director').href).toBe('/repertorio')
  })

  test('vuelve a la búsqueda', () => {
    expect(volverDeLectura('buscar', 'facil', 'miembro')).toEqual({
      href: '/buscar',
      etiqueta: 'Volver a la búsqueda',
    })
  })

  test('la búsqueda vuelve con su término', () => {
    expect(volverDeLectura('buscar', 'facil', 'miembro', 'jard')).toEqual({
      href: '/buscar?q=jard',
      etiqueta: 'Volver a la búsqueda',
    })
  })

  test('favoritas vuelve con su término, codificado', () => {
    expect(volverDeLectura('favoritas', 'alta', 'miembro', 'a b')).toEqual({
      href: '/favoritas?q=a%20b',
      etiqueta: 'Volver a tus favoritas',
    })
    expect(volverDeLectura('favoritas', 'facil', 'miembro', 'niño')).toEqual({
      href: '/favoritas?q=ni%C3%B1o',
      etiqueta: 'Volver a tus favoritas',
    })
  })

  test('sin término, la búsqueda y favoritas vuelven a su URL simple', () => {
    expect(volverDeLectura('buscar', 'facil', 'miembro', undefined).href).toBe('/buscar')
    expect(volverDeLectura('buscar', 'facil', 'miembro', '').href).toBe('/buscar')
    expect(volverDeLectura('favoritas', 'facil', 'miembro', undefined).href).toBe('/favoritas')
    expect(volverDeLectura('favoritas', 'facil', 'miembro', '').href).toBe('/favoritas')
  })

  test('el término no cambia los demás orígenes', () => {
    expect(volverDeLectura('misas', 'alta', 'miembro', 'jard').href).toBe('/misas')
  })

  test('sin origen o con uno desconocido cae en las canciones en Media y Alta', () => {
    expect(volverDeLectura(undefined, 'alta', 'miembro')).toEqual({
      href: '/repertorio',
      etiqueta: 'Volver a las canciones',
    })
    expect(volverDeLectura('https://otro.sitio', 'alta', 'miembro')).toEqual({
      href: '/repertorio',
      etiqueta: 'Volver a las canciones',
    })
  })

  test('desde Canciones vuelve a la misma lista, parado en la fila tocada', () => {
    const volver = '/repertorio?mas=ofertorio#fila-ofertorio-abc'
    expect(volverDeLectura('repertorio', 'facil', 'miembro', undefined, volver)).toEqual({
      href: volver,
      etiqueta: 'Volver a las canciones',
    })
    expect(volverDeLectura('repertorio', 'alta', 'director', undefined, '/repertorio?vista=todas&pagina=2#fila-todas-abc').href).toBe(
      '/repertorio?vista=todas&pagina=2#fila-todas-abc'
    )
  })

  test('una vuelta que no es de Canciones cae en el catálogo (sin redirección abierta)', () => {
    for (const malo of ['https://otro.sitio', '//otro.sitio/repertorio', '/admin', '/repertorio/../admin', 'javascript:alert(1)', '/repertorio\\x']) {
      expect(volverDeLectura('repertorio', 'facil', 'miembro', undefined, malo).href).toBe('/repertorio')
    }
    expect(volverDeLectura('repertorio', 'facil', 'miembro').href).toBe('/repertorio')
  })

  test('desde el buscador de Hoy vuelve a Hoy, en cualquier nivel', () => {
    expect(volverDeLectura('hoy', 'alta', 'director')).toEqual({ href: '/', etiqueta: 'Volver a Hoy' })
    expect(volverDeLectura('hoy', 'media', 'miembro')).toEqual({
      href: '/',
      etiqueta: 'Volver a Mi celebración',
    })
    // El término no viaja: Hoy no guarda la búsqueda.
    expect(volverDeLectura('hoy', 'facil', 'director', 'ven').href).toBe('/')
  })
})
