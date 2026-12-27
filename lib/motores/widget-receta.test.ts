import { describe, expect, it } from 'vitest'
import { acortarNombre, chipsDeReceta, instruccionesParaModelo, pedidoDeCancionero, recortarMotivo, validarReceta } from './widget-receta'
import { pintarWidget, type Fuentes } from './widget-datos'

const base = { nombre: 'Más cantadas', fuente: 'cantos', filtro: { tope: 3 }, forma: 'ranking' }

describe('validarReceta', () => {
  it('acepta una receta bien formada', () => {
    const r = validarReceta(base)
    expect(r.ok).toBe(true)
  })
  it('rechaza una forma que no sirve para la fuente', () => {
    expect(validarReceta({ ...base, forma: 'agenda' }).ok).toBe(false)
  })
  it('lecturas solo con su forma', () => {
    expect(validarReceta({ nombre: 'Hoy', fuente: 'lecturas', filtro: {}, forma: 'lecturas' }).ok).toBe(true)
    expect(validarReceta({ nombre: 'Hoy', fuente: 'lecturas', filtro: {}, forma: 'lista' }).ok).toBe(false)
    expect(validarReceta({ nombre: 'Hoy', fuente: 'lecturas', filtro: { momento: 'entrada' }, forma: 'lecturas' }).ok).toBe(false)
  })
  it('rechaza un filtro de otra fuente', () => {
    expect(validarReceta({ ...base, fuente: 'misas', forma: 'agenda', filtro: { momento: 'entrada' } }).ok).toBe(false)
    expect(validarReceta({ ...base, filtro: { cuando: 'proximas' } }).ok).toBe(false)
  })
  it('rechaza claves inventadas y topes fuera de rango', () => {
    expect(validarReceta({ ...base, filtro: { sql: 'drop' } }).ok).toBe(false)
    expect(validarReceta({ ...base, filtro: { tope: 50 } }).ok).toBe(false)
    expect(validarReceta({ ...base, extra: 1 }).ok).toBe(false)
  })
  it('devuelve el motivo cuando la IA dice que no se puede', () => {
    const r = validarReceta({ error: 'La app no sabe del clima.' })
    expect(r).toEqual({ ok: false, motivo: 'La app no sabe del clima.' })
  })
  it('rechaza lo que no es objeto', () => {
    expect(validarReceta('hola').ok).toBe(false)
    expect(validarReceta(null).ok).toBe(false)
  })
  it('celebración: necesita cuál, y solo con escena', () => {
    const cel = { nombre: 'Para matrimonio', fuente: 'celebracion', filtro: { celebracion: 'matrimonio' }, forma: 'escena' }
    expect(validarReceta(cel).ok).toBe(true)
    expect(validarReceta({ ...cel, filtro: {} }).ok).toBe(false)
    expect(validarReceta({ ...cel, forma: 'lista' }).ok).toBe(false)
    expect(validarReceta({ ...cel, filtro: { celebracion: 'funeral' } }).ok).toBe(false)
    expect(validarReceta({ ...base, filtro: { celebracion: 'matrimonio' } }).ok).toBe(false)
  })
  it('arma las chips', () => {
    const r = validarReceta(base)
    if (!r.ok) throw new Error()
    expect(chipsDeReceta(r.receta).map((c) => c.valor)).toEqual(['cantos', '3', 'ranking'])
  })
})

const datos: Fuentes = {
  cantos: [
    { id: 'a', titulo: 'Alfa', momentos: ['entrada'], veces: 2, ultima: '2026-12-01' },
    { id: 'b', titulo: 'Beta', momentos: ['comunion'], veces: 9, ultima: '2026-12-20' },
    { id: 'c', titulo: 'Gama', momentos: ['entrada'], veces: 0, ultima: null },
  ],
  misas: [
    { id: 'm1', nombre: 'Navidad', fecha: '2026-12-25', cantidadCantos: 10 },
    { id: 'm2', nombre: 'Adviento IV', fecha: '2026-12-20', cantidadCantos: 8 },
    { id: 'm3', nombre: 'Sin fecha', fecha: null, cantidadCantos: 0 },
  ],
  favoritas: [{ id: 'a', titulo: 'Alfa' }],
  lecturas: { url: 'https://x', partes: [{ tipo: 'evangelio', referencia: 'Lucas 1, 26-38', texto: 'En aquel tiempo…' }] },
  proximaMisa: {
    id: 'm1',
    nombre: 'Navidad',
    fecha: '2026-12-25',
    cantos: [
      { filaId: 'f2', titulo: 'Pan de vida', momento: 'Comunión', momentoOrden: 9, orden: 0 },
      { filaId: 'f1', titulo: 'Vienen con alegría', momento: 'Entrada', momentoOrden: 1, orden: 0 },
    ],
  },
  inscripciones: [
    { id: 'm2', nombre: 'Adviento IV', fecha: '2026-12-20', anotado: true },
    { id: 'm4', nombre: 'Año nuevo', fecha: '2027-01-01', anotado: false },
    { id: 'm1', nombre: 'Navidad', fecha: '2026-12-25', anotado: true },
    { id: 'm3', nombre: 'Sin fecha', fecha: null, anotado: false },
  ],
  celebracion: [
    { cantoId: 'c1', titulo: 'Ave María', celebracion: 'matrimonio', momentos: [{ nombre: 'Comunión', orden: 100 }] },
    { cantoId: 'c2', titulo: 'Marcha nupcial', celebracion: 'matrimonio', momentos: [{ nombre: 'Entrada de los novios', orden: 5 }, { nombre: 'Salida de los novios', orden: 125 }] },
    { cantoId: 'c3', titulo: 'Agua viva', celebracion: 'bautizo', momentos: [{ nombre: 'Rito del agua', orden: 45 }] },
    { cantoId: 'c4', titulo: 'Amor es paciente', celebracion: 'matrimonio', momentos: [] },
    { cantoId: 'c5', titulo: 'Alma misionera', celebracion: 'matrimonio', momentos: [{ nombre: 'Comunión', orden: 100 }] },
  ],
}

describe('pintarWidget', () => {
  it('ranking de más cantados con tope', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'cantos', filtro: { tope: 2 }, forma: 'ranking' }, datos, '2026-12-24')
    expect(p.forma === 'ranking' && p.filas.map((f) => f.texto)).toEqual(['Beta', 'Alfa'])
  })
  it('filtra por momento y cuenta', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'cantos', filtro: { momento: 'entrada' }, forma: 'numero' }, datos, '2026-12-24')
    expect(p).toEqual({ forma: 'numero', valor: 2, leyenda: 'cantos' })
  })
  it('olvidados: primero los nunca cantados', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'cantos', filtro: { orden: 'olvidados' }, forma: 'lista' }, datos, '2026-12-24')
    expect(p.forma === 'lista' && p.filas[0].texto).toBe('Gama')
  })
  it('agenda de próximas sin las sin fecha', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'misas', filtro: {}, forma: 'agenda' }, datos, '2026-12-24')
    expect(p.forma === 'agenda' && p.filas.map((f) => f.id)).toEqual(['m1'])
  })
  it('lecturas: nombre de la parte y cita', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'lecturas', filtro: {}, forma: 'lecturas' }, datos, '2026-12-24')
    expect(p).toEqual({ forma: 'lecturas', fuente: 'https://x', partes: [{ nombre: 'Evangelio', referencia: 'Lucas 1, 26-38', texto: 'En aquel tiempo…' }] })
  })
  it('lecturas sin traer: lista vacía, sin romper', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'lecturas', filtro: {}, forma: 'lecturas' }, { ...datos, lecturas: null }, '2026-12-24')
    expect(p.forma === 'lecturas' && p.partes).toEqual([])
  })
  it('playlist: cantos de la próxima misa en orden litúrgico, abriendo la lectura', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'proxima_misa', filtro: {}, forma: 'playlist' }, datos, '2026-12-24')
    expect(p.forma === 'playlist' && p.filas.map((f) => [f.texto, f.href])).toEqual([
      ['Vienen con alegría', '/misas/m1/f1'],
      ['Pan de vida', '/misas/m1/f2'],
    ])
  })
  it('playlist sin misa por delante', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'proxima_misa', filtro: {}, forma: 'playlist' }, { ...datos, proximaMisa: null }, '2026-12-24')
    expect(p).toEqual({ forma: 'playlist', misa: null, filas: [] })
  })
  it('inscripciones: solo las por delante con fecha, en orden', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'inscripciones', filtro: {}, forma: 'inscripcion' }, datos, '2026-12-24')
    expect(p.forma === 'inscripcion' && p.misas.map((m) => [m.id, m.anotado])).toEqual([['m1', true], ['m4', false]])
  })
  it('escena: los cantos de la celebración agrupados por momento, en orden litúrgico', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'celebracion', filtro: { celebracion: 'matrimonio' }, forma: 'escena' }, datos, '2026-12-24')
    expect(p.forma === 'escena' && p.grupos.map((g) => [g.momento, g.filas.map((f) => f.texto)])).toEqual([
      ['Entrada de los novios', ['Marcha nupcial']],
      ['Comunión', ['Alma misionera', 'Ave María']],
      ['Salida de los novios', ['Marcha nupcial']],
      ['Sin momento', ['Amor es paciente']],
    ])
    expect(p.forma === 'escena' && p.grupos[0].filas[0].href).toBe('/repertorio/c2')
  })
  it('escena: el tope es por momento', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'celebracion', filtro: { celebracion: 'matrimonio', tope: 1 }, forma: 'escena' }, datos, '2026-12-24')
    expect(p.forma === 'escena' && p.grupos.find((g) => g.momento === 'Comunión')!.filas.map((f) => f.texto)).toEqual(['Alma misionera'])
  })
  it('escena sin cantos marcados: vacía', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'celebracion', filtro: { celebracion: 'bautizo' }, forma: 'escena' }, { ...datos, celebracion: [] }, '2026-12-24')
    expect(p).toEqual({ forma: 'escena', celebracion: 'bautizo', grupos: [] })
  })
  it('pasadas, la más reciente primero', () => {
    const p = pintarWidget({ nombre: 'x', fuente: 'misas', filtro: { cuando: 'pasadas' }, forma: 'lista' }, datos, '2026-12-24')
    expect(p.forma === 'lista' && p.filas.map((f) => f.id)).toEqual(['m2'])
  })
})

describe('acortarNombre', () => {
  it('saca «Top 5» y corta en palabra entera', () => {
    expect(acortarNombre('Top 5 más cantadas en la comunión')).toBe('Más cantadas')
  })
  it('deja igual lo que ya es corto', () => expect(acortarNombre('Lecturas de hoy')).toBe('Lecturas de hoy'))
  it('una palabra larguísima se corta igual', () => expect(acortarNombre('a'.repeat(40)).length).toBe(24))
})

describe('pedidoDeCancionero', () => {
  it('devuelve el título recortado', () => {
    expect(pedidoDeCancionero({ cancionero: '  Misa de mi abuelita ' })).toBe('Misa de mi abuelita')
  })
  it('vacío, largo o de otra forma → null', () => {
    expect(pedidoDeCancionero({ cancionero: '' })).toBeNull()
    expect(pedidoDeCancionero({ cancionero: '   ' })).toBeNull()
    expect(pedidoDeCancionero({ cancionero: 'a'.repeat(81) })).toBeNull()
    expect(pedidoDeCancionero({ cancionero: 'a'.repeat(80) })).toBe('a'.repeat(80))
    expect(pedidoDeCancionero({ fuente: 'cantos' })).toBeNull()
    expect(pedidoDeCancionero({ cancionero: 3 })).toBeNull()
    expect(pedidoDeCancionero(null)).toBeNull()
    expect(pedidoDeCancionero('hola')).toBeNull()
  })
})

describe('recortarMotivo', () => {
  it('si cabe, igual', () => {
    expect(recortarMotivo('a'.repeat(10))).toBe('a'.repeat(10))
    expect(recortarMotivo('a'.repeat(200))).toBe('a'.repeat(200))
  })
  it('si no cabe, corta en palabra entera y agrega «…»', () => {
    const texto = Array.from({ length: 50 }, (_, i) => `pal${i}`).join(' ')
    expect(texto.length).toBeGreaterThan(200)
    const r = recortarMotivo(texto)
    expect(r.endsWith('…')).toBe(true)
    expect(r.length).toBeLessThanOrEqual(200)
    const sin = r.slice(0, -1)
    expect(texto.startsWith(sin)).toBe(true)
    expect(texto[sin.length]).toBe(' ')
  })
  it('una sola palabra larga se corta igual, sin pasarse', () => {
    const r = recortarMotivo('a'.repeat(250))
    expect(r.length).toBeLessThanOrEqual(200)
    expect(r.endsWith('…')).toBe(true)
  })
  it('validarReceta usa el recorte', () => {
    const texto = Array.from({ length: 50 }, (_, i) => `pal${i}`).join(' ')
    const r = validarReceta({ error: texto })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.motivo.endsWith('…')).toBe(true)
  })
})

describe('instruccionesParaModelo · cancioneros', () => {
  it('le enseña al modelo a pedir un cancionero', () => {
    const t = instruccionesParaModelo([])
    expect(t).toContain('"cancionero"')
    expect(t).toMatch(/160 letras/)
  })
})
