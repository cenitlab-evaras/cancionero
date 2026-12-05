import { cache } from 'react'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { esRolValido, type Rol, type RolLocal, type Sujeto } from '@/lib/permisos'
import {
  esNivelValido,
  nivelEfectivo,
  type Nivel,
  type NivelGuardado,
} from '@/lib/motores/nivel'

/**
 * El sujeto se arma UNA VEZ, del lado del servidor, y se pasa a los componentes.
 * No se reconstruye a mano en cada pantalla, para que ninguna se olvide del
 * portón `aprobado` ni del vínculo con el coro (PRD §8.3).
 */

export const COOKIE_CORO = 'cantoral_coro'

export type CoroDelUsuario = {
  id: string
  nombre: string
  parroquia: string | null
  rolLocal: RolLocal
}

export type SesionCantoral = {
  usuarioId: string
  email: string
  nombre: string | null
  sujeto: Sujeto
  /** Si `perfiles.rol` traía un valor que ESTA versión conoce. Ver `porQueNoEntra`. */
  rolReconocido: boolean
  coros: CoroDelUsuario[]
  /** El coro activo: el de la cookie si es válido, si no el primero. */
  coroActivo: CoroDelUsuario | null
  /**
   * El nivel de presentación que esta persona ve (2026-12-03). Se resuelve
   * acá, una vez por request, con el rol global y el local del coro activo.
   */
  nivel: Nivel
}

/**
 * Devuelve la sesión completa, o null si no hay usuario autenticado.
 *
 * Ojo con la diferencia que importa: un usuario SIN coros no es lo mismo que un
 * usuario sin acceso. El primero es un estado vacío legítimo (PRD §14).
 *
 * `cache()` la memoiza por request: `generateMetadata` y la página de `/` la
 * piden cada uno, y así comparten una sola lectura de sesión.
 */
export const obtenerSesion = cache(async (): Promise<SesionCantoral | null> => {
  const supabase = await createClient()

  // getSession LEE las cookies y solo va a la red si el token venció. Antes
  // era getUser(): un viaje a GoTrue en cada pantalla. La seguridad no cambia:
  // cada consulta sale con este mismo JWT y la RLS lo valida en PostgREST; acá
  // el sujeto solo decide qué se pinta y qué se ofrece (PRD §8.3).
  const {
    data: { session },
  } = await supabase.auth.getSession()
  const user = session?.user
  if (!user) return null

  // Perfil y coros en UNA consulta (2026-11-20): antes eran dos viajes en
  // serie. La RLS de `coro_acceso` deja al admin ver los vínculos de todos, por
  // eso el embebido se filtra por el perfil propio: «mis vínculos» no es «los
  // que puedo ver».
  const { data: perfil } = await supabase
    .from('perfiles')
    .select(
      'id, email, nombre, rol, aprobado, preferencias_perfil(modo), coro_acceso(rol_local, created_at, coros(id, nombre, parroquia))'
    )
    .eq('id', user.id)
    .maybeSingle()

  // Sin perfil (el trigger no alcanzó a correr) se trata como no aprobado:
  // el portón cierra hacia el NO.
  //
  // Y SE GUARDA SI EL ROL ERA RECONOCIBLE, que es distinto de cuál quedó. Sin
  // este dato, un rol que la app no conoce se vuelve indistinguible de un
  // `externo` legítimo, y la pantalla de espera termina afirmando que falta una
  // aprobación que ya está — pasó el 2026-09-03, al migrar `miembro` a
  // `usuario` sin desplegar. Cerrar hacia el NO está bien; perder el motivo, no.
  const rolReconocido = !!perfil && esRolValido(perfil.rol)
  const rol = rolReconocido ? (perfil!.rol as Rol) : 'externo'
  const aprobado = perfil?.aprobado ?? false

  const accesos = (
    (perfil as unknown as {
      coro_acceso?: {
        rol_local: string
        created_at: string | null
        coros: { id: string; nombre: string; parroquia: string | null } | null
      }[]
    })?.coro_acceso ?? []
  )
    .filter((a) => a.coros !== null)
    .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))

  const coros: CoroDelUsuario[] = accesos.map((a) => {
    const coro = a.coros as { id: string; nombre: string; parroquia: string | null }
    return {
      id: coro.id,
      nombre: coro.nombre,
      parroquia: coro.parroquia,
      rolLocal: a.rol_local as RolLocal,
    }
  })

  const cookieStore = await cookies()
  const preferido = cookieStore.get(COOKIE_CORO)?.value
  const coroActivo = coros.find((c) => c.id === preferido) ?? coros[0] ?? null

  // La elección guardada de nivel, normalizada: cualquier otro valor de la base
  // se trata como «todavía no eligió», nunca como un nivel por accidente.
  const guardadoCrudo =
    (perfil as unknown as { preferencias_perfil?: { modo: string | null } | null })
      ?.preferencias_perfil?.modo ?? null
  const nivelGuardado: NivelGuardado = esNivelValido(guardadoCrudo) ? guardadoCrudo : null

  return {
    usuarioId: user.id,
    email: perfil?.email ?? user.email ?? '',
    nombre: perfil?.nombre ?? null,
    sujeto: { rol, aprobado, rolLocal: coroActivo?.rolLocal ?? null },
    rolReconocido,
    coros,
    coroActivo,
    nivel: nivelEfectivo({ rol, rolLocal: coroActivo?.rolLocal ?? null, guardado: nivelGuardado }),
  }
})
