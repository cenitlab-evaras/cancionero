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
      etiqueta: 'Volver a Mi misa',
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
})
