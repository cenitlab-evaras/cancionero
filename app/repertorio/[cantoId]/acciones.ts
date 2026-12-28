'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { obtenerSesion } from '@/lib/sesion'
import { puede } from '@/lib/permisos'
import { normalizarSemitonos, transponer, transponerAcorde } from '@/lib/motores/transponer'
import { aplicarCorreccion, normalizarAcorde } from '@/lib/motores/corregir-acorde'
import { PIXELES, TAMANO_POR_DEFECTO, esTamanoValido } from '@/lib/motores/tamano-letra'
import { esColumnas } from '@/lib/motores/hoja-lectura'
import { soloCambianPosiciones } from '@/lib/motores/editar-acordes'
import { validarCanto } from '@/lib/motores/validar-canto'
import { QUIENES, huellaDeEstrofa, marcarEstrofa } from '@/lib/motores/quien-canta'

/**
 * Guarda la transposición del usuario para un canto (H3).
 *
 * Una server action es alcanzable por POST directo, no solo desde la UI, así
 * que valida la entrada con Zod y comprueba el rol en el servidor ADEMÁS de la
 * RLS. Sin esa comprobación previa, la RLS rechazaría en silencio con cero
 * filas afectadas y el usuario creería que guardó (PRD §8.3).
 *
 * El tamaño de letra ya no viaja acá: desde el 2026-10-17 es de la persona y se
 * guarda con `guardarTamanoLetra`. La columna vieja toma su default al insertar
 * y no se toca al actualizar.
 */

const Entrada = z.object({
  cantoId: z.string().uuid(),
  coroId: z.string().uuid(),
  transposicion: z.number().int().min(-11).max(11),
})

export type ResultadoPreferencia = { ok: true } | { ok: false; error: string }

export async function guardarTransposicion(raw: unknown): Promise<ResultadoPreferencia> {
  const datos = Entrada.parse(raw)

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }

  if (!puede(sesion.sujeto, 'guardar_preferencia_propia')) {
    return { ok: false, error: 'Tu cuenta todavía no está habilitada.' }
  }

  const supabase = await createClient()

  // `perfil_id` sale de la sesión, NUNCA del cliente: si viniera en la entrada,
  // cualquiera podría escribir la preferencia de otro. La RLS igual lo frena,
  // pero no se le deja ni intentarlo.
  const { error } = await supabase.from('preferencias_lectura').upsert(
    {
      perfil_id: sesion.usuarioId,
      canto_id: datos.cantoId,
      coro_id: datos.coroId,
      transposicion: normalizarSemitonos(datos.transposicion),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'perfil_id,canto_id' }
  )

  if (error) return { ok: false, error: 'No se guardó el cambio de tono. Revisa tu conexión.' }

  revalidatePath(`/repertorio/${datos.cantoId}`)
  return { ok: true }
}

/**
 * Guarda si esta persona quiere ver ESTE canto con acordes básicos
 * (docs/superpowers/specs/2026-12-25-acordes-basicos-design.md).
 *
 * Misma fila y misma política que la transposición: es por canto y por
 * persona. El upsert lleva solo `basico`, nunca `transposicion`: si la fila no
 * existía, la transposición toma su default (0); si existía, no se pisa. Y al
 * revés, `guardarTransposicion` no manda `basico`, así que tampoco lo apaga.
 *
 * Se revalida la ficha y las misas: la misa muestra el mismo canto con la
 * preferencia de quien lee, aunque el tono lo haya fijado el director.
 */

const EntradaBasico = z.object({
  cantoId: z.string().uuid(),
  coroId: z.string().uuid(),
  basico: z.boolean(),
})

export async function guardarBasico(raw: unknown): Promise<ResultadoPreferencia> {
  const entrada = EntradaBasico.safeParse(raw)
  if (!entrada.success) return { ok: false, error: 'Ese cambio no se entiende.' }
  const datos = entrada.data

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }

  if (!puede(sesion.sujeto, 'guardar_preferencia_propia')) {
    return { ok: false, error: 'Tu cuenta todavía no está habilitada.' }
  }

  const supabase = await createClient()

  // `perfil_id` sale de la sesión, nunca del cliente (igual que en H3).
  const { error } = await supabase.from('preferencias_lectura').upsert(
    {
      perfil_id: sesion.usuarioId,
      canto_id: datos.cantoId,
      coro_id: datos.coroId,
      basico: datos.basico,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'perfil_id,canto_id' }
  )

  if (error) return { ok: false, error: 'No se guardó el cambio. Revisa tu conexión.' }

  revalidatePath(`/repertorio/${datos.cantoId}`)
  revalidatePath('/misas', 'layout')
  return { ok: true }
}

/**
 * Guarda el tamaño de letra de esta PERSONA (2026-10-17, antes era por canto).
 *
 * Vale en todo el repertorio y en toda la misa: quien ve poco lo elige una vez.
 * Misma tabla y misma política que «ver acordes» (H11): cada uno escribe solo
 * la suya, y no cuelga de ningún coro.
 */
/**
 * «Ajustar al ancho» (2026-12-27): deja el tamaño como si nunca se hubiera
 * elegido. La lectura vuelve a achicar la letra hasta que el verso más largo
 * quepa (`tamanoAlAncho`), con el techo de su nivel.
 */
export async function volverAAjustarLetra(): Promise<ResultadoPreferencia> {
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }

  if (!puede(sesion.sujeto, 'guardar_preferencia_propia')) {
    return { ok: false, error: 'Tu cuenta todavía no está habilitada.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.from('preferencias_perfil').upsert(
    {
      perfil_id: sesion.usuarioId,
      tamano_letra: PIXELES[TAMANO_POR_DEFECTO],
      tamano_letra_elegido: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'perfil_id' }
  )

  if (error) return { ok: false, error: 'No se guardó el tamaño de letra. Revisa tu conexión.' }

  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function guardarTamanoLetra(valor: unknown): Promise<ResultadoPreferencia> {
  if (!esTamanoValido(valor)) {
    return { ok: false, error: 'Ese tamaño de letra no está disponible.' }
  }

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }

  if (!puede(sesion.sujeto, 'guardar_preferencia_propia')) {
    return { ok: false, error: 'Tu cuenta todavía no está habilitada.' }
  }

  const supabase = await createClient()

  const { error } = await supabase.from('preferencias_perfil').upsert(
    {
      perfil_id: sesion.usuarioId,
      tamano_letra: valor,
      // Tocar «Aa» es elegir: desde acá el tamaño guardado manda sobre el
      // Grande por defecto de Fácil (2026-11-25).
      tamano_letra_elegido: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'perfil_id' }
  )

  if (error) return { ok: false, error: 'No se guardó el tamaño de letra. Revisa tu conexión.' }

  // Todo canto que se abra después, en el repertorio o en la misa.
  revalidatePath('/', 'layout')
  return { ok: true }
}

/**
 * Guarda en cuántas columnas lee esta PERSONA en pantallas anchas (2026-12-25,
 * docs/superpowers/specs/2026-12-25-lectura-acordesweb-design.md §3).
 *
 * Igual que el tamaño de letra: de la persona, en todo el repertorio, en
 * `preferencias_perfil` (cada uno escribe solo la suya).
 */
export async function guardarColumnas(valor: unknown): Promise<ResultadoPreferencia> {
  if (!esColumnas(valor)) return { ok: false, error: 'Elige una o dos columnas.' }

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }

  if (!puede(sesion.sujeto, 'guardar_preferencia_propia')) {
    return { ok: false, error: 'Tu cuenta todavía no está habilitada.' }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from('preferencias_perfil')
    .upsert(
      { perfil_id: sesion.usuarioId, columnas: valor, updated_at: new Date().toISOString() },
      { onConflict: 'perfil_id' }
    )

  if (error) return { ok: false, error: 'No se guardaron las columnas. Revisa tu conexión.' }

  revalidatePath('/', 'layout')
  return { ok: true }
}

/**
 * Guarda si esta PERSONA quiere ver los acordes (H11).
 *
 * No lleva `cantoId` en la entrada porque la preferencia no es de un canto: es
 * de quien lee, y vale en todo el repertorio. Por eso tampoco lleva `coroId`:
 * la fila no cuelga de ningún coro y no hay alcance que comprobar.
 *
 * Se revalida el layout entero —no una ruta— porque el cambio afecta cualquier
 * canto que se abra después, no solo el que estaba en pantalla.
 */
export async function guardarMostrarAcordes(valor: unknown): Promise<ResultadoPreferencia> {
  const mostrar = z.boolean().parse(valor)

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a entrar.' }

  if (!puede(sesion.sujeto, 'guardar_preferencia_propia')) {
    return { ok: false, error: 'Tu cuenta todavía no está habilitada.' }
  }

  const supabase = await createClient()

  // `perfil_id` sale de la sesión, nunca del cliente (igual que en H3).
  const { error } = await supabase.from('preferencias_perfil').upsert(
    {
      perfil_id: sesion.usuarioId,
      mostrar_acordes: mostrar,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'perfil_id' }
  )

  if (error) return { ok: false, error: 'No pudimos guardar tu preferencia.' }

  revalidatePath('/repertorio', 'layout')
  return { ok: true }
}

/**
 * Corrige UN acorde en el lugar, desde la hoja de diagramas (H19-B).
 *
 * Es la misma capacidad que «Editar» (`editar_canto`, solo el director) y el
 * mismo `update` de `cantos.cifrado` que cubre `cantos_write`: cero cambios de
 * RLS. El rastro no se escribe acá — lo deja el trigger de H19-A, que no se
 * olvida, y por eso una corrección es UNA versión en el historial.
 *
 * Tres comprobaciones antes de escribir, en este orden:
 *
 *   1. **Que el canto sea el que se veía.** El cliente manda el cifrado tal
 *      como lo tenía en pantalla; si la base, transpuesta igual, ya no da ese
 *      texto, alguien editó el canto entretanto. Comparar solo el acorde tocado
 *      no alcanza: si se borró uno más arriba, el ordinal apunta a otro, y si
 *      ese se llama igual la corrección caería en un acorde que nadie tocó.
 *   2. **El nombre se baja al tono guardado.** El director escribe lo que ve
 *      (`G#7` con +2); la base guarda `F#7`. La transposición es de la persona,
 *      no del canto (decisión 10).
 *   3. **El `update` lleva el `updated_at` que se leyó**: si cambió entre la
 *      lectura y la escritura, afecta cero filas en vez de pisar.
 */

const NumeroAcorde = z.number().int().min(0).max(5000)
const NombreAcorde = z.string().max(20)

const EntradaCorreccion = z.object({
  cantoId: z.string().uuid(),
  transposicion: z.number().int().min(-11).max(11),
  /** El cifrado como lo veía el director: ya transpuesto. */
  vista: z.string().max(50000),
  correccion: z.discriminatedUnion('tipo', [
    z.object({
      tipo: z.literal('cambiar'),
      indice: NumeroAcorde,
      acorde: NombreAcorde,
      pasos: z.number().int().min(-200).max(200),
    }),
    z.object({ tipo: z.literal('borrar'), indice: NumeroAcorde }),
    z.object({
      tipo: z.literal('agregar'),
      despuesDe: NumeroAcorde,
      acorde: NombreAcorde,
      pasos: z.number().int().min(-200).max(200),
    }),
    // Arrastrar a una columna exacta de la letra (2026-11-17): no cambia el
    // nombre, solo dónde cae.
    z.object({
      tipo: z.literal('mover'),
      indice: NumeroAcorde,
      columna: z.number().int().min(0).max(2000),
    }),
  ]),
})

export type ResultadoCorreccionAcorde =
  { ok: true; indice: number | null } | { ok: false; error: string }

const NO_PUEDE_CORREGIR = 'No tienes permiso para cambiar el repertorio de este coro.'
const CAMBIO_ENTRETANTO = 'El canto cambió mientras lo corregías. Recárgalo y vuelve a intentar.'

export async function corregirAcorde(raw: unknown): Promise<ResultadoCorreccionAcorde> {
  const entrada = EntradaCorreccion.safeParse(raw)
  if (!entrada.success) return { ok: false, error: 'Esa corrección no se entiende.' }
  const { cantoId, vista, correccion } = entrada.data
  const n = normalizarSemitonos(entrada.data.transposicion)

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Sesión expirada. Vuelve a entrar.' }
  if (!sesion.coroActivo) return { ok: false, error: 'No perteneces a ningún coro.' }
  if (!puede(sesion.sujeto, 'editar_canto')) return { ok: false, error: NO_PUEDE_CORREGIR }

  const supabase = await createClient()

  const { data: canto, error: errorLectura } = await supabase
    .from('cantos')
    .select('cifrado, updated_at')
    .eq('id', cantoId)
    .maybeSingle()

  if (errorLectura) return { ok: false, error: 'No pudimos leer el canto.' }
  if (!canto) return { ok: false, error: 'Ese canto no está acá.' }

  // 1 · ¿Es el canto que se veía?
  if (transponer(canto.cifrado, n) !== vista) return { ok: false, error: CAMBIO_ENTRETANTO }

  // 2 · El nombre, al tono guardado. Se valida ANTES de transponer: un nombre
  // que no es acorde volvería intacto de `transponerAcorde` y pasaría.
  // Mover no lleva nombre: la columna es la misma en cualquier tono.
  let enTonoGuardado = correccion
  if (correccion.tipo === 'cambiar' || correccion.tipo === 'agregar') {
    const nombre = normalizarAcorde(correccion.acorde)
    if (nombre === null)
      return {
        ok: false,
        error: `«${correccion.acorde.trim()}» no es un acorde.`,
      }
    enTonoGuardado = { ...correccion, acorde: transponerAcorde(nombre, -n) }
  }

  const r = aplicarCorreccion(canto.cifrado, enTonoGuardado)
  if (!r.ok) return r

  // 3 · Escribe solo si nadie escribió desde la lectura.
  const { data, error } = await supabase
    .from('cantos')
    .update({ cifrado: r.cifrado, updated_at: new Date().toISOString() })
    .eq('id', cantoId)
    .eq('updated_at', canto.updated_at)
    .select('id')
    .maybeSingle()

  if (error) return { ok: false, error: 'No pudimos guardar la corrección.' }
  if (!data) {
    // Cero filas: o cambió entretanto, o la RLS dijo que no (§14). Se distingue
    // releyendo, para no culpar al permiso de lo que fue un choque.
    const { data: ahora } = await supabase
      .from('cantos')
      .select('updated_at')
      .eq('id', cantoId)
      .maybeSingle()
    return {
      ok: false,
      error: ahora && ahora.updated_at !== canto.updated_at ? CAMBIO_ENTRETANTO : NO_PUEDE_CORREGIR,
    }
  }

  revalidatePath(`/repertorio/${cantoId}`)
  revalidatePath(`/repertorio/${cantoId}/versiones`)
  return { ok: true, indice: r.indice }
}

/**
 * Guarda el modo «Editar acordes» de una vez
 * (docs/superpowers/specs/2026-12-25-editar-acordes-design.md).
 *
 * Una sola escritura de `cantos.cifrado` → una sola versión en el historial
 * (la deja el trigger de H19-A). Misma capacidad y misma RLS que «Corregir»
 * (`editar_canto`, `cantos_write`): cero cambios de permisos.
 *
 * El cliente manda el cifrado sobre el que editó (`base`, el ORIGINAL: el modo
 * no transpone), el cifrado nuevo y los ordinales de los acordes que movió.
 * Antes de escribir:
 *
 *   1. **Que el canto no cambió desde que se abrió el modo**: la base tiene que
 *      ser exactamente lo guardado. Si no, se pisaría el trabajo de otro.
 *   2. **Que solo cambiaron posiciones de acordes** (`soloCambianPosiciones`):
 *      misma letra, mismos acordes por línea, y los no tocados en su lugar. Una
 *      action es alcanzable por POST directo: esto impide usarla para reescribir
 *      el canto entero.
 *   3. **`validarCanto`**, la misma regla del formulario.
 *   4. El `update` lleva el `updated_at` leído: si alguien escribió entre la
 *      lectura y la escritura, afecta cero filas en vez de pisar.
 */
const EntradaEdicion = z.object({
  cantoId: z.string().uuid(),
  base: z.string().max(50000),
  cifrado: z.string().max(50000),
  tocados: z.array(z.number().int().min(0).max(5000)).max(5000),
})

const CAMBIO_MIENTRAS_EDITABAS =
  'Alguien cambió este canto mientras editabas. Recarga para ver la versión nueva.'

export async function guardarAcordesEditados(raw: unknown): Promise<ResultadoPreferencia> {
  const entrada = EntradaEdicion.safeParse(raw)
  if (!entrada.success) return { ok: false, error: 'Esos cambios no se entienden.' }
  const { cantoId, base, cifrado, tocados } = entrada.data

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Sesión expirada. Vuelve a entrar.' }
  if (!sesion.coroActivo) return { ok: false, error: 'No perteneces a ningún coro.' }
  if (!puede(sesion.sujeto, 'editar_canto')) return { ok: false, error: NO_PUEDE_CORREGIR }

  const supabase = await createClient()
  const { data: canto, error: errorLectura } = await supabase
    .from('cantos')
    .select('titulo, cifrado, updated_at')
    .eq('id', cantoId)
    .maybeSingle()
  if (errorLectura) return { ok: false, error: 'No pudimos leer el canto.' }
  if (!canto) return { ok: false, error: 'Ese canto no está acá.' }

  // 1 · ¿Es el canto sobre el que se editó?
  if (canto.cifrado !== base) return { ok: false, error: CAMBIO_MIENTRAS_EDITABAS }

  // 2 · Solo posiciones.
  if (!soloCambianPosiciones(base, cifrado, tocados)) {
    return { ok: false, error: 'Solo se pueden mover acordes: la letra y los acordes no cambian.' }
  }

  // 3 · La regla de siempre.
  const validado = validarCanto({ titulo: canto.titulo, cifrado })
  if (!validado.ok) {
    return { ok: false, error: Object.values(validado.errores)[0] ?? 'El canto no es válido.' }
  }

  if (cifrado === base) return { ok: true }

  // 4 · Una sola escritura, solo si nadie escribió desde la lectura.
  const { data, error } = await supabase
    .from('cantos')
    .update({ cifrado, updated_at: new Date().toISOString() })
    .eq('id', cantoId)
    .eq('updated_at', canto.updated_at)
    .select('id')
    .maybeSingle()
  if (error) return { ok: false, error: 'No pudimos guardar los cambios.' }
  if (!data) {
    const { data: ahora } = await supabase
      .from('cantos')
      .select('updated_at')
      .eq('id', cantoId)
      .maybeSingle()
    return {
      ok: false,
      error:
        ahora && ahora.updated_at !== canto.updated_at ? CAMBIO_MIENTRAS_EDITABAS : NO_PUEDE_CORREGIR,
    }
  }

  revalidatePath(`/repertorio/${cantoId}`)
  revalidatePath(`/repertorio/${cantoId}/versiones`)
  revalidatePath('/misas', 'layout')
  return { ok: true }
}

/**
 * El director marca quién canta una estrofa (herramienta «Quién canta cada
 * estrofa», 2026-10-17). La marca vive DENTRO del cifrado (`{x_canta: …}`,
 * ver `quien-canta.ts`), así que es el mismo `update` de `cantos.cifrado` que
 * una corrección de acorde: misma capacidad, misma RLS, y el trigger de H19-A
 * deja la versión en el historial.
 *
 * La pantalla manda la letra de la primera línea de la estrofa (`huella`): si
 * en la base esa estrofa ya no empieza así, alguien editó el canto entretanto.
 */
const EntradaMarca = z.object({
  cantoId: z.string().uuid(),
  estrofa: z.number().int().min(0).max(500),
  huella: z.string().max(500),
  canta: z.enum(QUIENES).nullable(),
})

export async function marcarQuienCanta(raw: unknown): Promise<ResultadoPreferencia> {
  const entrada = EntradaMarca.safeParse(raw)
  if (!entrada.success) return { ok: false, error: 'Esa marca no se entiende.' }
  const { cantoId, estrofa, huella, canta } = entrada.data

  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, error: 'Sesión expirada. Vuelve a entrar.' }
  if (!sesion.coroActivo) return { ok: false, error: 'No perteneces a ningún coro.' }
  if (!puede(sesion.sujeto, 'editar_canto')) return { ok: false, error: NO_PUEDE_CORREGIR }

  const supabase = await createClient()
  const { data: canto, error: errorLectura } = await supabase
    .from('cantos')
    .select('cifrado, updated_at')
    .eq('id', cantoId)
    .maybeSingle()
  if (errorLectura) return { ok: false, error: 'No pudimos leer el canto.' }
  if (!canto) return { ok: false, error: 'Ese canto no está acá.' }

  if (huellaDeEstrofa(canto.cifrado, estrofa) !== huella) return { ok: false, error: CAMBIO_ENTRETANTO }

  const cifrado = marcarEstrofa(canto.cifrado, estrofa, canta)
  if (cifrado === canto.cifrado) return { ok: true }

  const { data, error } = await supabase
    .from('cantos')
    .update({ cifrado, updated_at: new Date().toISOString() })
    .eq('id', cantoId)
    .eq('updated_at', canto.updated_at)
    .select('id')
    .maybeSingle()
  if (error) return { ok: false, error: 'No pudimos guardar la marca.' }
  // Cero filas: cambió entretanto o la RLS dijo que no (§14).
  if (!data) return { ok: false, error: CAMBIO_ENTRETANTO }

  // La marca se ve en la ficha y en cualquier misa que tenga el canto.
  revalidatePath(`/repertorio/${cantoId}`)
  revalidatePath(`/repertorio/${cantoId}/versiones`)
  revalidatePath('/misas', 'layout')
  return { ok: true }
}
