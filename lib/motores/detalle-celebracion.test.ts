import { describe, expect, test } from 'vitest'
import {
  avataresDeAnotados,
  lineaDeCabecera,
  nombreDeNivel,
  nombresDeAnotados,
  resumenDeAportes,
  resumenDeDetalles,
  textoDeMiInscripcion,
  textoDeNivel,
} from './detalle-celebracion'

/**
 * El detalle de una celebración, dirección B «Hoja + panel» (2026-12-25): los
 * cinco íconos mudos pasan a Detalles rotulados, y Quién va se compacta en
 * avatares, nombres y un resumen. Todo eso es texto calculado al leer.
 */

describe('textoDeNivel', () => {
  test('alta: cuántos de cuántos sin cantar', () => {
    expect(textoDeNivel({ nivel: 'alta', enEnsayo: 2, sinCantar: 1, total: 8 })).toBe('Alta · 1 de 8 sin cantar')
  })
  test('media: cuántos de cuántos en ensayo', () => {
    expect(textoDeNivel({ nivel: 'media', enEnsayo: 2, sinCantar: 0, total: 8 })).toBe('Media · 2 de 8 en ensayo')
  })
  test('baja: nada en ensayo', () => {
    expect(textoDeNivel({ nivel: 'baja', enEnsayo: 0, sinCantar: 0, total: 1 })).toBe('Baja · nada en ensayo')
  })
})

describe('nombreDeNivel', () => {
  test('con mayúscula inicial', () => {
    expect(nombreDeNivel('baja')).toBe('Baja')
    expect(nombreDeNivel('media')).toBe('Media')
    expect(nombreDeNivel('alta')).toBe('Alta')
  })
})

describe('resumenDeDetalles', () => {
  test('la línea plegada: tipo · lugar · coro · complejidad', () => {
    expect(
      resumenDeDetalles({ tipo: 'Misa', lugar: 'Capilla San José', coro: 'Coro San José', nivel: 'media' })
    ).toBe('Misa · Capilla San José · Coro San José · Complejidad media')
  })
  test('sin lugar (o en blanco) no deja un hueco entre puntos', () => {
    expect(resumenDeDetalles({ tipo: 'Ensayo', lugar: null, coro: 'Coro', nivel: 'baja' })).toBe(
      'Ensayo · Coro · Complejidad baja'
    )
    expect(resumenDeDetalles({ tipo: 'Ensayo', lugar: '   ', coro: 'Coro', nivel: 'baja' })).toBe(
      'Ensayo · Coro · Complejidad baja'
    )
  })
})

describe('lineaDeCabecera', () => {
  test('cantos, lecturas y anotados', () => {
    expect(lineaDeCabecera({ cantos: 8, conLecturas: true, anotados: 3 })).toBe(
      '8 cantos · con lecturas · 3 anotados'
    )
  })
  test('singulares', () => {
    expect(lineaDeCabecera({ cantos: 1, conLecturas: false, anotados: 1 })).toBe('1 canto · 1 anotado')
  })
  test('sin cantos, sin lecturas y nadie anotado', () => {
    expect(lineaDeCabecera({ cantos: 0, conLecturas: false, anotados: 0 })).toBe('Sin cantos')
  })
  test('los anotados que no se pueden ver no se cuentan', () => {
    expect(lineaDeCabecera({ cantos: 5, conLecturas: false, anotados: null })).toBe('5 cantos')
  })
})

describe('nombresDeAnotados', () => {
  test('solo el primer nombre, unidos con «y»', () => {
    expect(nombresDeAnotados([{ nombre: 'Marta Díaz' }])).toBe('Marta')
    expect(nombresDeAnotados([{ nombre: 'Marta Díaz' }, { nombre: 'Javier Rojas' }])).toBe('Marta y Javier')
    expect(
      nombresDeAnotados([{ nombre: 'Marta Díaz' }, { nombre: 'Javier Rojas' }, { nombre: 'Camila Soto' }])
    ).toBe('Marta, Javier y Camila')
  })
  test('quien pregunta va primero y se dice «Tú»', () => {
    expect(
      nombresDeAnotados([{ nombre: 'Marta Díaz' }, { nombre: 'Pedro Paz', esYo: true }])
    ).toBe('Tú y Marta')
  })
  test('más de tres: los primeros y cuántos más', () => {
    const p = ['Ana A', 'Bea B', 'Carla C', 'Dora D', 'Eva E'].map((nombre) => ({ nombre }))
    expect(nombresDeAnotados(p)).toBe('Ana, Bea y 3 más')
  })
  test('sin nombre cargado: «Alguien», no un hueco', () => {
    expect(nombresDeAnotados([{ nombre: null }, { nombre: '  ' }])).toBe('Alguien y Alguien')
  })
  test('nadie: cadena vacía', () => {
    expect(nombresDeAnotados([])).toBe('')
  })
})

describe('resumenDeAportes', () => {
  test('cuántos cantan, tocan y van sin decir cómo', () => {
    expect(
      resumenDeAportes([
        { aporte: 'vocal' },
        { aporte: 'instrumental' },
        { aporte: 'vocal' },
      ])
    ).toBe('2 cantan · 1 toca')
    expect(resumenDeAportes([{ aporte: 'vocal' }, { aporte: 'asistencia' }, { aporte: 'asistencia' }])).toBe(
      '1 canta · 2 van'
    )
    expect(resumenDeAportes([{ aporte: 'instrumental' }, { aporte: 'instrumental' }])).toBe('2 tocan')
  })
  test('nadie: cadena vacía', () => {
    expect(resumenDeAportes([])).toBe('')
  })
})

describe('textoDeMiInscripcion', () => {
  test('lo que dice el botón de Anotarme', () => {
    expect(textoDeMiInscripcion(null)).toBe('Anotarme')
    expect(textoDeMiInscripcion({ aporte: 'vocal', instrumento: null })).toBe('Voy a cantar')
    expect(textoDeMiInscripcion({ aporte: 'instrumental', instrumento: 'guitarra' })).toBe('Voy con guitarra')
    expect(textoDeMiInscripcion({ aporte: 'instrumental', instrumento: 'percusion' })).toBe('Voy con percusión')
    expect(textoDeMiInscripcion({ aporte: 'asistencia', instrumento: null })).toBe('Voy')
  })
})

describe('avataresDeAnotados', () => {
  const inscritos = [
    { perfilId: 'a', nombre: 'Marta Díaz', aporte: 'vocal' as const, instrumento: null },
    { perfilId: 'b', nombre: 'Javier Rojas', aporte: 'instrumental' as const, instrumento: 'guitarra' },
    { perfilId: 'c', nombre: 'Camila Soto', aporte: 'vocal' as const, instrumento: null },
  ]
  const fichas = [
    { perfilId: 'a', tesitura: 'soprano' },
    { perfilId: 'b', tesitura: 'tenor' },
    { perfilId: 'c', tesitura: 'mezzosoprano' },
  ]

  test('iniciales y la cuerda de quien canta; quien toca va en neutro', () => {
    const r = avataresDeAnotados(inscritos, fichas, null)
    expect(r.visibles).toEqual([
      { perfilId: 'a', iniciales: 'MD', nombre: 'Marta Díaz', cuerda: 'soprano' },
      { perfilId: 'b', iniciales: 'JR', nombre: 'Javier Rojas', cuerda: null },
      { perfilId: 'c', iniciales: 'CS', nombre: 'Camila Soto', cuerda: 'contralto' },
    ])
    expect(r.resto).toBe(0)
  })

  test('sin ficha visible, la cuerda queda en null', () => {
    const r = avataresDeAnotados(inscritos, [], null)
    expect(r.visibles.map((v) => v.cuerda)).toEqual([null, null, null])
  })

  test('quien pregunta va primero', () => {
    const r = avataresDeAnotados(inscritos, fichas, 'c')
    expect(r.visibles.map((v) => v.perfilId)).toEqual(['c', 'a', 'b'])
  })

  test('hasta el máximo, y el resto como cuenta', () => {
    const muchos = Array.from({ length: 6 }, (_, i) => ({
      perfilId: `p${i}`,
      nombre: `Persona ${i}`,
      aporte: 'vocal' as const,
      instrumento: null,
    }))
    const r = avataresDeAnotados(muchos, [], null, 4)
    expect(r.visibles).toHaveLength(4)
    expect(r.resto).toBe(2)
  })
})
