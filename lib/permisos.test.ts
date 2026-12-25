import { describe, expect, test } from 'vitest'
import {
  CAPACIDADES,
  capacidadesDe,
  esRolValido,
  nombreDelRol,
  porQueNoEntra,
  puede,
  rutaInicial,
  type Sujeto,
} from './permisos'

// Sujetos de referencia. El rolLocal viaja EN el sujeto: ninguna pantalla lo
// resuelve por su cuenta (PRD §8.3).
const admin: Sujeto = { rol: 'admin', aprobado: true, rolLocal: null }
const director: Sujeto = { rol: 'usuario', aprobado: true, rolLocal: 'director' }
const miembro: Sujeto = { rol: 'usuario', aprobado: true, rolLocal: 'miembro' }
const sinVinculo: Sujeto = { rol: 'usuario', aprobado: true, rolLocal: null }
const pendiente: Sujeto = { rol: 'usuario', aprobado: false, rolLocal: 'director' }

describe('el portón `aprobado`', () => {
  test('un sujeto no aprobado no puede NINGUNA capacidad, ni siendo director', () => {
    for (const capacidad of CAPACIDADES) {
      expect(puede(pendiente, capacidad)).toBe(false)
    }
  })

  test('un admin no aprobado tampoco puede nada', () => {
    const adminSinAprobar: Sujeto = { rol: 'admin', aprobado: false, rolLocal: null }
    expect(puede(adminSinAprobar, 'aprobar_perfil')).toBe(false)
    expect(capacidadesDe(adminSinAprobar)).toEqual([])
  })
})

describe('ver_ficha_del_coro — H14 y el admin que también dirige', () => {
  test('un admin suelto no lee las fichas del coro', () => {
    expect(puede(admin, 'ver_ficha_del_coro')).toBe(false)
  })

  test('un admin que dirige el coro activo SÍ las lee: manda el vínculo', () => {
    const adminDirector: Sujeto = { rol: 'admin', aprobado: true, rolLocal: 'director' }
    expect(puede(adminDirector, 'ver_ficha_del_coro')).toBe(true)
  })

  test('el director las lee y el miembro no', () => {
    expect(puede(director, 'ver_ficha_del_coro')).toBe(true)
    expect(puede(miembro, 'ver_ficha_del_coro')).toBe(false)
  })
})

describe('editar_canto — la celda que define el hito de edición', () => {
  test('un miembro NO puede editar un canto, en ningún caso', () => {
    expect(puede(miembro, 'editar_canto')).toBe(false)
    expect(puede(miembro, 'archivar_canto')).toBe(false)
  })

  test('un miembro sin vínculo al coro tampoco puede', () => {
    expect(puede(sinVinculo, 'editar_canto')).toBe(false)
  })

  test('un director SÍ puede — pero solo por su vínculo al coro', () => {
    expect(puede(director, 'editar_canto')).toBe(true)
  })

  test('un admin puede', () => {
    expect(puede(admin, 'editar_canto')).toBe(true)
  })
})

describe('el versionado del cifrado — H19-A, y su asimetría deliberada', () => {
  test('el MIEMBRO ve el historial: para eso existe', () => {
    // No es una concesión. PRODUCT define el éxito como «que la corrección que
    // hace un músico le llegue a los demás»; si solo el director pudiera ver
    // que un acorde cambió, la corrección seguiría siendo invisible para quien
    // la toca.
    expect(puede(miembro, 'ver_versiones_canto')).toBe(true)
  })

  test('pero NO puede volver atrás: eso es escribir el repertorio', () => {
    expect(puede(miembro, 'restaurar_version_canto')).toBe(false)
  })

  test('el director puede las dos', () => {
    expect(puede(director, 'ver_versiones_canto')).toBe(true)
    expect(puede(director, 'restaurar_version_canto')).toBe(true)
  })

  test('sin vínculo al coro no se ve ningún historial', () => {
    expect(puede(sinVinculo, 'ver_versiones_canto')).toBe(false)
  })

  test('un externo no ve nada', () => {
    const externo: Sujeto = { rol: 'externo', aprobado: true, rolLocal: null }
    expect(puede(externo, 'ver_versiones_canto')).toBe(false)
    expect(puede(externo, 'restaurar_version_canto')).toBe(false)
  })

  test('NADIE tiene capacidad de ESCRIBIR historial — no existe como capacidad', () => {
    // La ausencia es deliberada y esta prueba la protege: si alguna vez alguien
    // agrega `editar_version_canto` a la matriz, este test lo pone en rojo y
    // obliga a leer la migración, que no tiene política de escritura.
    // `comparar_version` (2026-12-25) se leyó contra esto: compara el canto con
    // un texto pegado, no toca `canto_version` ni escribe nada.
    expect(CAPACIDADES.filter((c) => c.includes('version'))).toEqual([
      'ver_versiones_canto',
      'restaurar_version_canto',
      'comparar_version',
    ])
  })
})

describe('ver_preferencia_ajena — nadie, tampoco el admin', () => {
  test('los tres roles reciben false', () => {
    expect(puede(admin, 'ver_preferencia_ajena')).toBe(false)
    expect(puede(director, 'ver_preferencia_ajena')).toBe(false)
    expect(puede(miembro, 'ver_preferencia_ajena')).toBe(false)
  })
})

describe('lectura del repertorio', () => {
  test('un miembro aprobado puede ver el repertorio y leer un canto', () => {
    expect(puede(miembro, 'ver_repertorio')).toBe(true)
    expect(puede(miembro, 'leer_canto')).toBe(true)
  })

  test('un miembro puede guardar su propia preferencia', () => {
    expect(puede(miembro, 'guardar_preferencia_propia')).toBe(true)
    // H15 · la primera escritura del miembro en dato que el coro entero lee.
    expect(puede(miembro, 'inscribirse_a_misa')).toBe(true)
    expect(puede(miembro, 'ver_inscripciones')).toBe(true)
    // H17 · la segunda: proponer un canto. Proponer no es asignar.
    expect(puede(miembro, 'sugerir_canto')).toBe(true)
    expect(puede(miembro, 'ver_sugerencias')).toBe(true)
  })

  test('un externo aprobado no ve el repertorio', () => {
    const externo: Sujeto = { rol: 'externo', aprobado: true, rolLocal: null }
    expect(puede(externo, 'ver_repertorio')).toBe(false)
  })
})

describe('solicitudes del bot', () => {
  test('resolver_solicitud es solo del admin', () => {
    expect(puede(admin, 'resolver_solicitud')).toBe(true)
    expect(puede(director, 'resolver_solicitud')).toBe(false)
    expect(puede(miembro, 'resolver_solicitud')).toBe(false)
    expect(puede(sinVinculo, 'resolver_solicitud')).toBe(false)
    expect(puede({ rol: 'externo', aprobado: true, rolLocal: null }, 'resolver_solicitud')).toBe(false)
  })
})

describe('cargar cantos', () => {
  test('cargar un canto nuevo es solo del admin (piloto, 2026-12-22); el director sigue corrigiendo', () => {
    expect(puede(admin, 'cargar_canto')).toBe(true)
    expect(puede(director, 'cargar_canto')).toBe(false)
    expect(puede(miembro, 'cargar_canto')).toBe(false)
    expect(puede({ rol: 'externo', aprobado: true, rolLocal: null }, 'cargar_canto')).toBe(false)
    expect(puede(director, 'editar_canto')).toBe(true)
  })
})

describe('comparar con otra versión', () => {
  test('solo el admin compara (2026-12-25): ni el director ni el músico, con o sin vínculo', () => {
    expect(puede(admin, 'comparar_version')).toBe(true)
    // El dueño usa una sola cuenta, admin y director a la vez: sigue pudiendo.
    expect(puede({ rol: 'admin', aprobado: true, rolLocal: 'director' }, 'comparar_version')).toBe(true)
    expect(puede(director, 'comparar_version')).toBe(false)
    expect(puede(miembro, 'comparar_version')).toBe(false)
    expect(puede(sinVinculo, 'comparar_version')).toBe(false)
    expect(puede({ rol: 'externo', aprobado: true, rolLocal: null }, 'comparar_version')).toBe(false)
    expect(puede({ rol: 'admin', aprobado: false, rolLocal: null }, 'comparar_version')).toBe(false)
  })
})

describe('gasto de IA', () => {
  test('administrar_ia es solo del admin (2026-12-25), con o sin coro; ni el director', () => {
    expect(puede(admin, 'administrar_ia')).toBe(true)
    expect(puede({ rol: 'admin', aprobado: true, rolLocal: 'director' }, 'administrar_ia')).toBe(true)
    expect(puede(director, 'administrar_ia')).toBe(false)
    expect(puede(miembro, 'administrar_ia')).toBe(false)
    expect(puede(sinVinculo, 'administrar_ia')).toBe(false)
    expect(puede({ rol: 'externo', aprobado: true, rolLocal: null }, 'administrar_ia')).toBe(false)
    expect(puede({ rol: 'admin', aprobado: false, rolLocal: null }, 'administrar_ia')).toBe(false)
  })
})

describe('gobierno', () => {
  test('solo el admin crea coros y aprueba perfiles', () => {
    expect(puede(admin, 'crear_coro')).toBe(true)
    expect(puede(admin, 'aprobar_perfil')).toBe(true)
    expect(puede(director, 'crear_coro')).toBe(false)
    expect(puede(director, 'aprobar_perfil')).toBe(false)
  })

  test('el director administra los miembros de su coro; el miembro no', () => {
    expect(puede(director, 'administrar_miembros')).toBe(true)
    expect(puede(miembro, 'administrar_miembros')).toBe(false)
    // Pero no puede inscribirse a un coro del que no es parte, ni ver quién va.
    expect(puede(sinVinculo, 'inscribirse_a_misa')).toBe(false)
    expect(puede(sinVinculo, 'ver_inscripciones')).toBe(false)
    expect(puede(sinVinculo, 'sugerir_canto')).toBe(false)
    // Y proponer NO es asignar: el miembro sigue sin poder meter el canto.
    expect(puede(miembro, 'asignar_cantos_misa')).toBe(false)
  })

  test('solo el admin edita los catálogos globales', () => {
    expect(puede(admin, 'editar_catalogo')).toBe(true)
    expect(puede(director, 'editar_catalogo')).toBe(false)
  })
})

describe('invitaciones — el gobierno de coros (2026-11-25)', () => {
  const externo: Sujeto = { rol: 'externo', aprobado: true, rolLocal: null }

  test('solo el admin invita directores', () => {
    expect(puede(admin, 'invitar_director')).toBe(true)
    expect(puede(director, 'invitar_director')).toBe(false)
    expect(puede(miembro, 'invitar_director')).toBe(false)
    expect(puede(externo, 'invitar_director')).toBe(false)
  })

  test('invitar miembros exige dirigir el coro, incluso para el admin', () => {
    // Un admin SUELTO no invita miembros: la invitación es del coro, no del rol
    // global. Si además dirige el coro activo, la capacidad le llega por el
    // vínculo, igual que editar el repertorio.
    expect(puede(admin, 'invitar_miembro')).toBe(false)
    const adminDirector: Sujeto = { rol: 'admin', aprobado: true, rolLocal: 'director' }
    expect(puede(adminDirector, 'invitar_miembro')).toBe(true)
    expect(puede(director, 'invitar_miembro')).toBe(true)
    expect(puede(miembro, 'invitar_miembro')).toBe(false)
    expect(puede(externo, 'invitar_miembro')).toBe(false)
  })

  test('un director revocado (sin aprobar) no invita a nadie', () => {
    // El portón `aprobado` cierra todo ANTES de mirar el vínculo: si le revocan
    // la aprobación, el director deja de poder invitar a su propio coro.
    expect(puede(pendiente, 'invitar_miembro')).toBe(false)
    expect(puede(pendiente, 'invitar_director')).toBe(false)
    expect(puede(pendiente, 'aceptar_invitacion')).toBe(false)
  })

  test('aceptar la invitación es de cualquiera que ya haya entrado', () => {
    // La invitación puede ser de director o de miembro, y el invitado todavía no
    // tiene vínculo con el coro: la capacidad no puede exigirlo.
    expect(puede(admin, 'aceptar_invitacion')).toBe(true)
    expect(puede(director, 'aceptar_invitacion')).toBe(true)
    expect(puede(miembro, 'aceptar_invitacion')).toBe(true)
    expect(puede(sinVinculo, 'aceptar_invitacion')).toBe(true)
    expect(puede(externo, 'aceptar_invitacion')).toBe(true)
  })
})

describe('rutaInicial — una sola fuente de enrutamiento', () => {
  test('el no aprobado va al portón', () => {
    expect(rutaInicial(pendiente, false)).toBe('/esperando-aprobacion')
  })
  test('el miembro con coro va a Mi misa', () => {
    expect(rutaInicial(miembro, true)).toBe('/')
  })
  test('el director con coro va a Hoy', () => {
    expect(rutaInicial(director, true)).toBe('/')
  })
  test('el admin con coro usa el shell del coro', () => {
    expect(rutaInicial(admin, true)).toBe('/')
  })
  test('el admin sin coro tiene casa en Cuentas y coros', () => {
    expect(rutaInicial(admin, false)).toBe('/admin/perfiles')
  })
  test('un usuario aprobado sin coro va a Tus coros', () => {
    expect(rutaInicial(sinVinculo, false)).toBe('/coros')
  })
  test('un externo aprobado no tiene a dónde ir todavía', () => {
    const externo: Sujeto = { rol: 'externo', aprobado: true, rolLocal: null }
    expect(rutaInicial(externo, false)).toBe('/esperando-aprobacion')
  })
  test('un rol desconocido con vínculo residual no entra al coro', () => {
    const externo: Sujeto = { rol: 'externo', aprobado: true, rolLocal: 'miembro' }
    expect(rutaInicial(externo, true)).toBe('/esperando-aprobacion')
  })
})

describe('esRolValido', () => {
  test('un rol desconocido nunca se trata como válido', () => {
    expect(esRolValido('director')).toBe(false) // director es rol_local, no rol global
    expect(esRolValido('admin')).toBe(true)
    expect(esRolValido('usuario')).toBe(true)
  })
})

describe('porQueNoEntra', () => {
  test('sin aprobar, el portón manda por encima de todo', () => {
    expect(porQueNoEntra({ aprobado: false, rolReconocido: true, tieneCoro: true })).toBe(
      'sin_aprobar'
    )
  })

  test('aprobado pero con un rol que esta versión no conoce', () => {
    // El caso real del 2026-09-03: la base migró `miembro` a `usuario` y la app
    // desplegada todavía no lo conocía. `sesion.ts` cerró hacia el NO —bien— y
    // la pantalla dijo «nadie habilitó tu cuenta», que era FALSO: estaba
    // aprobada. Un motivo propio existe para no volver a afirmar eso.
    expect(porQueNoEntra({ aprobado: true, rolReconocido: false, tieneCoro: true })).toBe(
      'rol_desconocido'
    )
  })

  test('aprobado y con rol conocido, pero sin coro todavía', () => {
    expect(porQueNoEntra({ aprobado: true, rolReconocido: true, tieneCoro: false })).toBe('sin_coro')
  })

  test('sin nada que impida entrar devuelve null', () => {
    expect(porQueNoEntra({ aprobado: true, rolReconocido: true, tieneCoro: true })).toBe(null)
  })

  test('el portón gana aunque además el rol sea desconocido', () => {
    // Los dos son ciertos, pero el que hay que decir es el que la persona puede
    // hacer algo al respecto: pedir que la aprueben.
    expect(porQueNoEntra({ aprobado: false, rolReconocido: false, tieneCoro: false })).toBe(
      'sin_aprobar'
    )
  })
})

describe('ensayo — §21.5 (H23)', () => {
  const ajeno: Sujeto = { rol: 'externo', aprobado: true, rolLocal: null }

  test('ensayar lo puede todo el coro, y nadie de fuera', () => {
    expect(puede(miembro, 'ensayar_canto')).toBe(true)
    expect(puede(director, 'ensayar_canto')).toBe(true)
    expect(puede(admin, 'ensayar_canto')).toBe(true)
    expect(puede(sinVinculo, 'ensayar_canto')).toBe(false)
    expect(puede(ajeno, 'ensayar_canto')).toBe(false)
  })

  test('el borrador, subir, publicar, exportar y ver los trabajos son del director', () => {
    for (const c of [
      'ver_partitura_borrador',
      'subir_partitura',
      'publicar_partitura',
      'exportar_audio',
      'ver_trabajos',
    ] as const) {
      expect(puede(miembro, c)).toBe(false)
      expect(puede(director, c)).toBe(true)
      expect(puede(admin, c)).toBe(true)
      expect(puede(ajeno, c)).toBe(false)
    }
  })
})

describe('nombreDelRol — lo que dice la cabecera (2026-10-17)', () => {
  test('con qué credenciales se está: el rol EN ESTE CORO manda sobre el global', () => {
    expect(nombreDelRol(admin)).toBe('Administrador')
    expect(nombreDelRol(director)).toBe('Director')
    expect(nombreDelRol(miembro)).toBe('Miembro')
    expect(nombreDelRol(sinVinculo)).toBe('Sin coro')
    expect(nombreDelRol({ rol: 'externo', aprobado: true, rolLocal: null })).toBe('Externo')
  })

  test('sin aprobar no es ningún rol todavía', () => {
    expect(nombreDelRol(pendiente)).toBe('Sin aprobar')
  })
})

describe('cancioneros personales (2026-12-25)', () => {
  const externo: Sujeto = { rol: 'externo', aprobado: true, rolLocal: null }

  test('armar un cancionero es de cualquiera vinculado al coro; un externo no', () => {
    expect(puede(miembro, 'armar_cancionero')).toBe(true)
    expect(puede(director, 'armar_cancionero')).toBe(true)
    expect(puede(sinVinculo, 'armar_cancionero')).toBe(false)
    expect(puede(externo, 'armar_cancionero')).toBe(false)
  })

  test('dejar de compartir con el coro y marcar «letra pública» son del director', () => {
    for (const capacidad of ['moderar_cancionero', 'marcar_letra_publica'] as const) {
      expect(puede(miembro, capacidad)).toBe(false)
      expect(puede(director, capacidad)).toBe(true)
      expect(puede(externo, capacidad)).toBe(false)
    }
  })

  test('el admin las tiene solo si dirige el coro activo: manda el vínculo', () => {
    const adminDirector: Sujeto = { rol: 'admin', aprobado: true, rolLocal: 'director' }
    expect(puede(admin, 'armar_cancionero')).toBe(false)
    expect(puede(admin, 'moderar_cancionero')).toBe(false)
    expect(puede(adminDirector, 'moderar_cancionero')).toBe(true)
    expect(puede(adminDirector, 'marcar_letra_publica')).toBe(true)
  })
})
