import { describe, expect, it, vi } from 'vitest'
import { unirseConQrFlujo, type PasosUnirse } from './unirse'

function pasos(sobre: Partial<PasosUnirse> = {}): PasosUnirse {
  return {
    reservar: vi.fn(async () => ({ nombre: 'Ana' })),
    crearCuenta: vi.fn(async () => ({ ok: true as const })),
    entrar: vi.fn(async () => true),
    aceptar: vi.fn(async () => true),
    fallar: vi.fn(async () => ({ anulado: false })),
    liberar: vi.fn(async () => {}),
    ...sobre,
  }
}

const cuentaNueva = { email: 'ana@ejemplo.cl', clave: 'clave-segura', tieneCuenta: false }
const cuentaExistente = { ...cuentaNueva, tieneCuenta: true }

describe('unirseConQrFlujo', () => {
  it('cuenta nueva: reserva, crea con el nombre del QR, entra y acepta', async () => {
    const p = pasos()
    expect(await unirseConQrFlujo(p, cuentaNueva)).toEqual({ ok: true })
    expect(p.crearCuenta).toHaveBeenCalledWith('ana@ejemplo.cl', 'clave-segura', 'Ana')
    expect(p.entrar).toHaveBeenCalledWith('ana@ejemplo.cl', 'clave-segura')
    expect(p.aceptar).toHaveBeenCalled()
    expect(p.fallar).not.toHaveBeenCalled()
  })

  it('reserva antes de crear la cuenta: sin reserva no se crea nada', async () => {
    const p = pasos({ reservar: vi.fn(async () => null) })
    const r = await unirseConQrFlujo(p, cuentaNueva)
    expect(r.ok).toBe(false)
    expect(p.crearCuenta).not.toHaveBeenCalled()
    expect(p.entrar).not.toHaveBeenCalled()
  })

  it('cuenta existente: no crea cuenta', async () => {
    const p = pasos()
    expect(await unirseConQrFlujo(p, cuentaExistente)).toEqual({ ok: true })
    expect(p.crearCuenta).not.toHaveBeenCalled()
  })

  it('contraseña incorrecta cuenta como fallo y no acepta', async () => {
    const p = pasos({ entrar: vi.fn(async () => false) })
    const r = await unirseConQrFlujo(p, cuentaExistente)
    expect(r).toEqual({ ok: false, error: 'El correo o la contraseña no coinciden.' })
    expect(p.fallar).toHaveBeenCalledTimes(1)
    expect(p.aceptar).not.toHaveBeenCalled()
  })

  it('correo ya registrado cuenta como fallo', async () => {
    const p = pasos({ crearCuenta: vi.fn(async () => ({ ok: false as const, yaExiste: true })) })
    const r = await unirseConQrFlujo(p, cuentaNueva)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/Ya tengo cuenta/)
    expect(p.fallar).toHaveBeenCalledTimes(1)
    expect(p.entrar).not.toHaveBeenCalled()
  })

  it('al quinto fallo avisa que el QR quedó anulado', async () => {
    const p = pasos({ entrar: vi.fn(async () => false), fallar: vi.fn(async () => ({ anulado: true })) })
    const r = await unirseConQrFlujo(p, cuentaExistente)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/anuló/)
  })

  it('si aceptar falla, libera la reserva sin contarlo como fallo', async () => {
    const p = pasos({ aceptar: vi.fn(async () => false) })
    const r = await unirseConQrFlujo(p, cuentaNueva)
    expect(r.ok).toBe(false)
    expect(p.liberar).toHaveBeenCalledTimes(1)
    expect(p.fallar).not.toHaveBeenCalled()
  })

  it('un error inesperado al crear la cuenta libera la reserva', async () => {
    const p = pasos({ crearCuenta: vi.fn(async () => ({ ok: false as const, yaExiste: false })) })
    const r = await unirseConQrFlujo(p, cuentaNueva)
    expect(r.ok).toBe(false)
    expect(p.liberar).toHaveBeenCalledTimes(1)
    expect(p.fallar).not.toHaveBeenCalled()
  })
})
