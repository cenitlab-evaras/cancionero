import { describe, expect, test } from 'vitest'
import { volverDeLectura } from './volver'

describe('volverDeLectura', () => {
  test('vuelve a favoritas con su nombre', () => {
    expect(volverDeLectura('favoritas')).toEqual({
      href: '/favoritas',
      etiqueta: 'Volver a tus favoritas',
    })
  })

  test('vuelve a cada origen conocido', () => {
    expect(volverDeLectura('misas')).toEqual({
      href: '/misas',
      etiqueta: 'Volver a las misas',
    })
    expect(volverDeLectura('historial')).toEqual({
      href: '/historial',
      etiqueta: 'Volver al historial',
    })
    expect(volverDeLectura('sugerencias')).toEqual({
      href: '/sugerencias',
      etiqueta: 'Volver a sugerencias',
    })
  })

  test('sin origen o con uno desconocido cae en las canciones', () => {
    expect(volverDeLectura(undefined)).toEqual({
      href: '/repertorio',
      etiqueta: 'Volver a las canciones',
    })
    expect(volverDeLectura('https://otro.sitio')).toEqual({
      href: '/repertorio',
      etiqueta: 'Volver a las canciones',
    })
  })
})
