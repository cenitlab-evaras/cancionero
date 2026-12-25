/**
 * Unirse con un QR personal sin sesión previa: el orden de los pasos
 * (2026-12-25, apertura pública).
 *
 * Por qué existe: antes se comprobaba que el QR servía, se creaba la cuenta y
 * recién al aceptar se marcaba usado. Eso dejaba dos huecos:
 *   · varios envíos en paralelo con el mismo QR creaban varias cuentas;
 *   · con «Ya tengo cuenta», el servidor probaba la contraseña de cualquier
 *     correo sin límite (llega a Supabase por la red interna, fuera del límite
 *     de intentos de Traefik), y un fallo no gastaba el QR.
 *
 * Ahora: primero se RESERVA el QR (atómico, un intento a la vez); cada fallo de
 * contraseña o de correo ya registrado se cuenta, y al quinto el QR se anula.
 * Los pasos se inyectan para poder probar el orden sin base ni red.
 */

export type ResultadoUnirse = { ok: true } | { ok: false; error: string }

export type PasosUnirse = {
  /** Reserva el QR por un rato. `null` si no sirve, está en uso o se anuló. */
  reservar: () => Promise<{ nombre: string } | null>
  crearCuenta: (
    email: string,
    clave: string,
    nombre: string
  ) => Promise<{ ok: true } | { ok: false; yaExiste: boolean }>
  /** Abre la sesión. `false` si el correo o la contraseña no coinciden. */
  entrar: (email: string, clave: string) => Promise<boolean>
  /** Acepta el QR con la sesión recién abierta. */
  aceptar: () => Promise<boolean>
  /** Cuenta un fallo y suelta la reserva. `anulado` si fue el último permitido. */
  fallar: () => Promise<{ anulado: boolean }>
  /** Suelta la reserva sin contar fallo (errores que no son del usuario). */
  liberar: () => Promise<void>
}

const NO_SIRVE =
  'Este QR ya se usó, se anuló, venció o alguien lo está usando ahora. Pide uno nuevo al director o intenta en un par de minutos.'
const ANULADO = 'Hubo demasiados intentos fallidos y el QR se anuló. Pide uno nuevo al director.'
const NO_COINCIDEN = 'El correo o la contraseña no coinciden.'
const YA_EXISTE = 'Ya hay una cuenta con ese correo. Marca «Ya tengo cuenta» y entra con tu contraseña.'
const NO_CREADA = 'No pudimos crear tu cuenta. Intenta en un rato.'
const NO_ACEPTADO = 'No pudimos unirte al coro. Intenta de nuevo en un momento.'

export async function unirseConQrFlujo(
  pasos: PasosUnirse,
  cuenta: { email: string; clave: string; tieneCuenta: boolean }
): Promise<ResultadoUnirse> {
  const reserva = await pasos.reservar()
  if (!reserva) return { ok: false, error: NO_SIRVE }

  const fallo = async (mensaje: string): Promise<ResultadoUnirse> => {
    const { anulado } = await pasos.fallar()
    return { ok: false, error: anulado ? ANULADO : mensaje }
  }

  if (!cuenta.tieneCuenta) {
    const creada = await pasos.crearCuenta(cuenta.email, cuenta.clave, reserva.nombre)
    if (!creada.ok) {
      if (creada.yaExiste) return fallo(YA_EXISTE)
      await pasos.liberar()
      return { ok: false, error: NO_CREADA }
    }
  }

  if (!(await pasos.entrar(cuenta.email, cuenta.clave))) return fallo(NO_COINCIDEN)

  if (!(await pasos.aceptar())) {
    await pasos.liberar()
    return { ok: false, error: NO_ACEPTADO }
  }
  return { ok: true }
}
