import { describe, expect, it } from 'vitest'
import { leerHostsInternos } from './hosts-internos'

describe('leerHostsInternos', () => {
  it('lee el formato de ExtraHosts de Docker: host:ip', () => {
    expect(leerHostsInternos('supabase.cenitlab.cl:172.16.1.1')).toEqual(
      new Map([['supabase.cenitlab.cl', '172.16.1.1']])
    )
  })

  it('acepta varios separados por coma y espacios sobrantes', () => {
    const hosts = leerHostsInternos(' a.cl:10.0.0.1 , b.cl:10.0.0.2 ')
    expect([...hosts]).toEqual([
      ['a.cl', '10.0.0.1'],
      ['b.cl', '10.0.0.2'],
    ])
  })

  it('compara el host sin mayúsculas', () => {
    expect(leerHostsInternos('Supabase.Cenitlab.CL:172.16.1.1').get('supabase.cenitlab.cl')).toBe(
      '172.16.1.1'
    )
  })

  it('vacío o ausente no mapea nada', () => {
    expect(leerHostsInternos(undefined).size).toBe(0)
    expect(leerHostsInternos('').size).toBe(0)
  })

  it('descarta entradas mal formadas en vez de inventar una IP', () => {
    expect(leerHostsInternos('sin-ip,host:no-es-ip,:1.2.3.4,ok.cl:1.2.3.4').size).toBe(1)
  })
})
