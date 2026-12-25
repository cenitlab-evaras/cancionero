/**
 * Matriz de capacidades de Cantoral — docs/PRD.md §8.2.
 *
 * Función PURA, segura para el cliente: sin acceso a datos, sin `process.env`,
 * sin importar nada del servidor.
 *
 * Esta matriz NO es la seguridad: la seguridad es la RLS. Esto es la interfaz.
 * Regla de arbitraje (PRD §8.3): si las dos discrepan, MANDA LA RLS y la
 * discrepancia es un bug — no se "arregla" aflojando la política para que la
 * pantalla funcione.
 */

/**
 * Rol GLOBAL, en `public.perfiles`. Qué TIPO de cosas puede hacer alguien.
 *
 * `admin` NO es un tipo de persona del coro: es la cuenta de instalación
 * —aprueba altas, crea coros— y no se nombra en ninguna pantalla del coro.
 * Dentro de un coro hay dos y solo dos: director y miembro (ver abajo).
 *
 * El valor común se llama `usuario` y no `miembro` a propósito: `miembro` es
 * el rol LOCAL, y dos columnas con el mismo valor significando cosas distintas
 * es exactamente lo que PRD §5 prohíbe.
 */
export const ROLES = ['admin', 'usuario', 'externo'] as const
export type Rol = (typeof ROLES)[number]

/**
 * Rol EN UN CORO, en `public.coro_acceso`. Sobre CUÁLES actúa.
 *
 * Los dos únicos tipos de persona del coro. El director arma el repertorio y
 * las misas; el miembro lee y toca.
 */
export const ROLES_LOCALES = ['director', 'miembro'] as const
export type RolLocal = (typeof ROLES_LOCALES)[number]

/**
 * Quién pregunta, respecto del coro activo. Se pasa el sujeto completo —no solo
 * el rol— para que ninguna pantalla se olvide del portón `aprobado` ni resuelva
 * el vínculo al coro por su cuenta.
 *
 * `rolLocal: null` significa "no está vinculado al coro activo".
 */
export type Sujeto = {
  rol: Rol
  aprobado: boolean
  rolLocal: RolLocal | null
}

export const CAPACIDADES = [
  'ver_coro',
  'ver_repertorio',
  'ver_misa',
  'leer_canto',
  'guardar_preferencia_propia',
  'ver_preferencia_ajena',
  'editar_ficha_propia',
  'ver_ficha_del_coro',
  'editar_canto',
  'archivar_canto',
  'ver_versiones_canto',
  'restaurar_version_canto',
  'asignar_momentos',
  'inscribirse_a_misa',
  'ver_inscripciones',
  'sugerir_canto',
  'ver_sugerencias',
  'editar_misa',
  'asignar_cantos_misa',
  'quitar_canto_misa',
  'administrar_miembros',
  'crear_coro',
  'aprobar_perfil',
  'editar_catalogo',
  // §21.5 · el bloque de ensayo (H23–H26).
  'ensayar_canto',
  'ver_partitura_borrador',
  'subir_partitura',
  'publicar_partitura',
  'exportar_audio',
  'ver_trabajos',
  // 2026-11-25 · el gobierno por invitación.
  'invitar_director',
  'invitar_miembro',
  'aceptar_invitacion',
  // 2026-12-20 · las solicitudes que llegan por el bot de WhatsApp.
  'resolver_solicitud',
  // 2026-12-22 · cargar un canto NUEVO (no corregir uno): solo el admin, desde
  // Herramientas. El director sigue corrigiendo con `editar_canto`.
  'cargar_canto',
  // 2026-12-24 · widgets de Hoy armados con IA. Armar es de cada vinculado;
  // compartirlo con todo el coro, del director.
  'armar_widget',
  'compartir_widget',
  // 2026-12-24 · celebraciones: cualquiera sugiere; el director marca y aprueba.
  'sugerir_celebracion',
  'marcar_celebracion',
  // 2026-12-25 · comparar un canto con otra versión pegada: solo el admin, y en
  // la primera entrega solo MIRA las diferencias (no escribe nada).
  'comparar_version',
  // 2026-12-25 · el gasto de IA: ver el panel y cambiar los topes. Solo el admin,
  // por el rol global (la RLS de `ia_ajustes` e `ia_consumo` exige `es_admin()`).
  'administrar_ia',
  // 2026-12-25 · cancioneros personales: cada vinculado arma los suyos; el
  // director los saca del coro si son indebidos y marca qué letras salen por
  // el enlace público.
  'armar_cancionero',
  'moderar_cancionero',
  'marcar_letra_publica',
] as const
export type Capacidad = (typeof CAPACIDADES)[number]

/**
 * Una celda es `true`, `false`, o condicional al vínculo con el coro.
 *
 * `solo_director` existe porque el permiso de editar no depende del rol global
 * sino del rol EN ESE CORO. Fingir que es booleano obliga a resolver la
 * condición en cada pantalla, y ahí es donde una se la olvida.
 */
type Celda = boolean | 'solo_director' | 'solo_vinculado'

/**
 * Sin celdas ambiguas: cada par rol × capacidad está cerrado.
 * Espejo exacto de la tabla del PRD §8.2.
 */
const MATRIZ: Record<Rol, Record<Capacidad, Celda>> = {
  admin: {
    ver_coro: true,
    ver_repertorio: true,
    ver_misa: true,
    leer_canto: true,
    guardar_preferencia_propia: true,
    ver_preferencia_ajena: false, // nadie, tampoco el admin
    // H14 · La ficha la lee el director del coro. Un admin SUELTO no tiene por
    // qué leer la edad de nadie; pero si además dirige el coro activo, la
    // capacidad le corresponde por el vínculo, no por el rol global
    // (2026-11-20: el dueño usa una sola cuenta, admin y director a la vez).
    editar_ficha_propia: 'solo_vinculado',
    ver_ficha_del_coro: 'solo_director',
    // H15: inscribirse es declarar algo sobre uno mismo en un coro. Sin
    // vínculo no hay nada que declarar.
    inscribirse_a_misa: 'solo_vinculado',
    ver_inscripciones: 'solo_vinculado',
    sugerir_canto: 'solo_vinculado',
    ver_sugerencias: 'solo_vinculado',
    editar_canto: true,
    // Archivar es del coro, y el admin no dirige ninguno: la capacidad la
    // resuelve el vínculo, igual que editar.
    archivar_canto: true,
    // H19-A. Ver el historial acompaña a ver el repertorio; volver atrás
    // acompaña a editarlo. Ninguna de las dos permite ESCRIBIR en
    // `canto_version`: eso no lo puede nadie, y lo hace cumplir la RLS.
    ver_versiones_canto: true,
    restaurar_version_canto: true,
    asignar_momentos: true,
    editar_misa: true,
    asignar_cantos_misa: true,
    quitar_canto_misa: true,
    administrar_miembros: true,
    crear_coro: true,
    aprobar_perfil: true,
    editar_catalogo: true,
    ensayar_canto: true,
    ver_partitura_borrador: true,
    subir_partitura: true,
    publicar_partitura: true,
    exportar_audio: true,
    ver_trabajos: true,
    // 2026-11-25 · El admin invita DIRECTORES por email. Invitar MIEMBROS desde
    // la pantalla del coro es del coro: un admin suelto no, uno que además
    // dirige el coro activo sí, por el vínculo y no por el rol global. Aceptar
    // es de cualquiera. 2026-12-20 · El admin SÍ invita miembros a cualquier
    // coro al resolver una solicitud del bot: eso va por `resolver_solicitud`
    // (y la rama `miembro` + `es_admin()` de `invitacion_insert`), no por esta celda.
    invitar_director: true,
    invitar_miembro: 'solo_director',
    aceptar_invitacion: true,
    // Aprobar, sumar o descartar una solicitud del bot es del admin. La RLS de
    // `solicitud` y la rama `miembro` de `invitacion_insert` lo hacen cumplir.
    resolver_solicitud: true,
    cargar_canto: true,
    armar_widget: 'solo_vinculado',
    compartir_widget: 'solo_director',
    sugerir_celebracion: 'solo_vinculado',
    marcar_celebracion: 'solo_director',
    // Por el rol global, no por el vínculo: el admin lo ve en cualquier coro.
    comparar_version: true,
    administrar_ia: true,
    armar_cancionero: 'solo_vinculado',
    moderar_cancionero: 'solo_director',
    marcar_letra_publica: 'solo_director',
  },
  usuario: {
    ver_coro: 'solo_vinculado',
    ver_repertorio: 'solo_vinculado',
    ver_misa: 'solo_vinculado',
    leer_canto: 'solo_vinculado',
    guardar_preferencia_propia: true,
    ver_preferencia_ajena: false,
    // H14: la ficha la carga cada uno; el director del coro la lee.
    editar_ficha_propia: 'solo_vinculado',
    ver_ficha_del_coro: 'solo_director',
    // H15 · LA PRIMERA ESCRITURA DEL MIEMBRO EN DATO COMPARTIDO (§19.5). Y la
    // primera lectura compartida de algo personal: a diferencia de la ficha,
    // acá el coro entero ve quién va, porque para eso existe el dato.
    //
    // No hay capacidad de inscribir a OTRO, ni siquiera para el director: la
    // inscripción es una declaración de la persona sobre sí misma.
    inscribirse_a_misa: 'solo_vinculado',
    ver_inscripciones: 'solo_vinculado',
    // H17 · la SEGUNDA escritura del miembro en dato compartido (§19.5). El
    // director propone como cualquiera: proponer no es asignar, y asignar
    // sigue siendo suyo y solo suyo.
    sugerir_canto: 'solo_vinculado',
    ver_sugerencias: 'solo_vinculado',
    editar_canto: 'solo_director',
    // Sacar un canto de circulación es del director: con el admin fuera del
    // coro, él es la máxima autoridad dentro de él. Y no borra nada — §16.
    archivar_canto: 'solo_director',
    // H19-A · LA ASIMETRÍA ES EL HITO. Ver el historial lo puede TODO EL CORO,
    // porque PRODUCT define el éxito como «que la corrección que hace un músico
    // le llegue a los demás»: el que abre un canto y ve un acorde distinto al
    // que recuerda tiene derecho a ver que cambió ayer y quién lo cambió, sin
    // preguntarle a nadie. Volver atrás, en cambio, es escribir el repertorio,
    // y eso sigue siendo del director como desde H1.
    ver_versiones_canto: 'solo_vinculado',
    restaurar_version_canto: 'solo_director',
    asignar_momentos: 'solo_director',
    editar_misa: 'solo_director',
    asignar_cantos_misa: 'solo_director',
    quitar_canto_misa: 'solo_director',
    administrar_miembros: 'solo_director',
    crear_coro: false,
    aprobar_perfil: false,
    editar_catalogo: false,
    // §21.5 · Ensayar es de todo el coro: escuchar no cambia nada. Todo lo que
    // produce archivos o decide qué se publica es del director. Exportar
    // también, por decisión del dueño (2026-10-17): el director hace los
    // archivos y los manda al grupo, y el conversor atiende uno a la vez.
    // Escribir una pista o el estado de un trabajo no es una capacidad de
    // nadie: lo hace el conversor con la clave de servicio (como H19-A).
    ensayar_canto: 'solo_vinculado',
    ver_partitura_borrador: 'solo_director',
    subir_partitura: 'solo_director',
    publicar_partitura: 'solo_director',
    exportar_audio: 'solo_director',
    ver_trabajos: 'solo_director',
    // 2026-11-25 · Un director nunca invita a otro director: eso es del admin.
    // Invitar miembros es exactamente lo que ya hace administrar_miembros, y
    // aceptar una invitación no exige vínculo: es la puerta de entrada a él.
    invitar_director: false,
    invitar_miembro: 'solo_director',
    aceptar_invitacion: true,
    resolver_solicitud: false,
    cargar_canto: false,
    armar_widget: 'solo_vinculado',
    compartir_widget: 'solo_director',
    sugerir_celebracion: 'solo_vinculado',
    marcar_celebracion: 'solo_director',
    // Decisión del dueño (2026-12-25): ni el director. Cambiar el canto sigue
    // siendo «Editar acordes»; esto es solo para mirar.
    comparar_version: false,
    // Ni el director: el gasto es de la instalación, no del coro.
    administrar_ia: false,
    armar_cancionero: 'solo_vinculado',
    moderar_cancionero: 'solo_director',
    marcar_letra_publica: 'solo_director',
  },
  externo: {
    ver_coro: false,
    ver_repertorio: false,
    ver_misa: false,
    leer_canto: false,
    guardar_preferencia_propia: true,
    ver_preferencia_ajena: false,
    // Un externo no está en ningún coro: no hay ficha que cargar.
    editar_ficha_propia: false,
    ver_ficha_del_coro: false,
    inscribirse_a_misa: false,
    ver_inscripciones: false,
    sugerir_canto: false,
    ver_sugerencias: false,
    editar_canto: false,
    archivar_canto: false,
    ver_versiones_canto: false,
    restaurar_version_canto: false,
    asignar_momentos: false,
    editar_misa: false,
    asignar_cantos_misa: false,
    quitar_canto_misa: false,
    administrar_miembros: false,
    crear_coro: false,
    aprobar_perfil: false,
    editar_catalogo: false,
    ensayar_canto: false,
    ver_partitura_borrador: false,
    subir_partitura: false,
    publicar_partitura: false,
    exportar_audio: false,
    ver_trabajos: false,
    // 2026-11-25 · Un externo no invita a nadie, pero sí puede aceptar: es la
    // única capacidad que lo saca de la puerta sin aflojar ninguna otra celda.
    invitar_director: false,
    invitar_miembro: false,
    aceptar_invitacion: true,
    resolver_solicitud: false,
    cargar_canto: false,
    armar_widget: false,
    compartir_widget: false,
    sugerir_celebracion: false,
    marcar_celebracion: false,
    comparar_version: false,
    administrar_ia: false,
    armar_cancionero: false,
    moderar_cancionero: false,
    marcar_letra_publica: false,
  },
}

/**
 * `aprobado` es el portón: un rol sin aprobación no puede nada.
 * Va dentro del sujeto para que no se pueda consultar la matriz sin mirarlo.
 */
export function puede(sujeto: Sujeto, capacidad: Capacidad): boolean {
  if (!sujeto.aprobado) return false
  const celda = MATRIZ[sujeto.rol]?.[capacidad]
  if (celda === undefined) return false
  // Los casos condicionales cierran hacia el NO: sin vínculo, no se concede.
  if (celda === 'solo_director') return sujeto.rolLocal === 'director'
  if (celda === 'solo_vinculado') return sujeto.rolLocal !== null
  return celda
}

/** Las capacidades de un sujeto, para pintar navegación o menús. */
export function capacidadesDe(sujeto: Sujeto): Capacidad[] {
  return CAPACIDADES.filter((c) => puede(sujeto, c))
}

/**
 * Por qué esta persona no está viendo la app — y **solo la razón verdadera**.
 *
 * NACE DE UN ERROR CONCRETO, el 2026-09-03. La base migró el rol global de
 * `miembro` a `usuario` y la versión desplegada todavía no conocía ese valor.
 * `sesion.ts` hizo lo correcto —cerrar hacia el NO, tratando el rol
 * irreconocible como `externo`—, pero la pantalla de espera afirmaba «todavía
 * nadie habilitó tu cuenta» cuando la cuenta **estaba aprobada**. El sistema se
 * comportó bien y la pantalla mintió, que es la peor combinación: manda a la
 * persona a pedir algo que ya tiene.
 *
 * Por eso la razón se calcula acá, en una función pura con test, y no se deduce
 * del destino de la ruta.
 *
 * EL ORDEN NO ES ARBITRARIO: si falta la aprobación, eso es lo que se dice
 * aunque además el rol sea desconocido. Es lo único sobre lo que la persona
 * puede hacer algo —pedir que la aprueben—; lo otro lo arregla un despliegue.
 */
export type MotivoSinAcceso = 'sin_aprobar' | 'rol_desconocido' | 'sin_coro'

export function porQueNoEntra(estado: {
  aprobado: boolean
  /** Si `perfiles.rol` trae un valor que ESTA versión de la app conoce. */
  rolReconocido: boolean
  tieneCoro: boolean
}): MotivoSinAcceso | null {
  if (!estado.aprobado) return 'sin_aprobar'
  if (!estado.rolReconocido) return 'rol_desconocido'
  if (!estado.tieneCoro) return 'sin_coro'
  return null
}

/** A dónde va este usuario al entrar. Una sola fuente para el enrutamiento. */
export function rutaInicial(sujeto: Sujeto, tieneCoro: boolean): string {
  if (!sujeto.aprobado) return '/esperando-aprobacion'
  // El admin con coro usa el shell del coro; sin vínculo, su casa es la
  // pantalla de gobierno, no el selector de coros vacío (2026-12-02).
  if (sujeto.rol === 'admin') return tieneCoro ? '/' : '/admin/perfiles'
  // Solo un rol reconocido entra al coro; un `externo` con vínculo residual
  // no se cuela en `/` (design: rol desconocido → portón).
  if (sujeto.rol === 'usuario') return tieneCoro ? '/' : '/coros'
  return '/esperando-aprobacion'
}

/**
 * Sobre CUÁNTOS coros actúa un rol. No es booleano, por eso no vive en la
 * matriz: el alcance real lo impone la RLS con `puede_ver_coro(id)`, y esto solo
 * le sirve a la interfaz para saber si mostrar el selector de coro.
 */
export function alcance(rol: Rol): 'todos' | 'vinculados' {
  return rol === 'admin' ? 'todos' : 'vinculados'
}

/** Un rol desconocido nunca se trata como válido. */
export function esRolValido(valor: string): valor is Rol {
  return (ROLES as readonly string[]).includes(valor)
}

/**
 * Con qué credenciales se está mirando la app, en una palabra (2026-10-17).
 *
 * Lo pidió el dueño después de quedar como `ajeno@` sin darse cuenta: una
 * pantalla sin partituras parecía una falla cuando era la RLS haciendo su
 * trabajo. Va en la cabecera de todas las pantallas de gestión.
 *
 * El rol EN EL CORO ACTIVO manda sobre el global: un `usuario` es «Director»
 * en un coro y «Miembro» en otro. El admin no dirige coros: es «Administrador».
 */
export function nombreDelRol(sujeto: Sujeto): string {
  if (!sujeto.aprobado) return 'Sin aprobar'
  if (sujeto.rol === 'admin') return 'Administrador'
  if (sujeto.rol === 'externo') return 'Externo'
  if (sujeto.rolLocal === 'director') return 'Director'
  if (sujeto.rolLocal === 'miembro') return 'Miembro'
  return 'Sin coro'
}
