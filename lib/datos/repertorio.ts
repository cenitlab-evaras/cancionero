import { createClient } from '@/lib/supabase/server'
import { coincideBusqueda, normalizarBusqueda } from '@/lib/motores/busqueda'
import { normalizarEstado, type EstadoCanto } from '@/lib/motores/estado-canto'
import type { CancionDeCatalogo } from '@/lib/motores/catalogo'
import { ordenarMomento } from '@/lib/motores/orden-en-el-momento'
import { normalizarHerramientas, type Herramienta } from '@/lib/motores/herramientas'
import { PIXELES, TAMANO_POR_DEFECTO, presetDePixeles } from '@/lib/motores/tamano-letra'
import { esNivelValido, type NivelGuardado } from '@/lib/motores/nivel'
import { esColumnas, type Columnas } from '@/lib/motores/hoja-lectura'

/**
 * Consultas del repertorio.
 *
 * NO se re-chequean permisos antes del query: la RLS decide qué filas salen. Si
 * el usuario no tiene alcance sobre el coro, `data` viene vacío y eso es
 * correcto — pero la RUTA sí tiene que distinguir vacío de sin-acceso
 * (PRD §14), y para eso está `puedeVerCoro`.
 */

export type CantoDeLista = {
  id: string
  titulo: string
  autor: string | null
  tonalidadOriginal: string | null
  /** Número en el cancionero impreso: es como el coro los busca de memoria. */
  fuenteNumero: number | null
  /** Página del cancionero impreso: es lo que muestra la lista. */
  fuentePagina: number | null
  /** H10. Se normaliza al leer: la pantalla nunca ve un valor crudo de la base. */
  estado: EstadoCanto
}

export type GrupoDeMomento = {
  codigo: string
  nombre: string
  orden: number
  cantos: CantoDeLista[]
}

type FilaCanto = {
  id: string
  titulo: string
  tonalidad_original: string | null
  fuente_numero: number | null
  fuente_pagina: number | null
  estado: string
  autores: { nombre: string } | null
  canto_momentos: {
    /** El lugar del canto en ESE momento; nulo = sin ordenar (2026-10-17). */
    orden?: number | null
    momentos_liturgicos: { codigo: string; nombre: string; orden: number } | null
  }[]
  /** 2026-12-24 · Solo lo trae `catalogoDelCoro`. */
  canto_celebracion?: { celebracion: string }[]
}

/**
 * El repertorio de un coro, agrupado por momento litúrgico y filtrado por el
 * término de búsqueda (RF-02). El filtrado usa el motor puro, no `ilike`:
 * ignorar acentos es una regla del producto, no del motor de base de datos.
 *
 * Un momento sin cantos no se devuelve: no se dibuja un grupo vacío (PRD §14).
 *
 * Los ARCHIVADOS no salen. El filtro va en la consulta y no al recorrer porque
 * el contador del pie lee esta misma lista: filtrando después habría un momento
 * en que el número y la lista no coinciden, y ese momento siempre termina
 * quedándose.
 */
export async function repertorioPorMomento(
  coroId: string,
  busqueda = ''
): Promise<GrupoDeMomento[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('cantos')
    .select(
      'id, titulo, tonalidad_original, fuente_numero, fuente_pagina, estado, autores(nombre), canto_momentos(orden, momentos_liturgicos(codigo, nombre, orden))'
    )
    .eq('coro_id', coroId)
    .neq('estado', 'archivado')
    .order('titulo', { ascending: true })

  if (error) throw error

  const grupos = new Map<string, GrupoDeMomento & { lugares: Map<string, number | null> }>()

  for (const fila of (data ?? []) as unknown as FilaCanto[]) {
    const autor = fila.autores?.nombre ?? null
    if (!coincideBusqueda({ titulo: fila.titulo, autor, numero: fila.fuente_numero }, busqueda)) continue

    const canto: CantoDeLista = {
      id: fila.id,
      titulo: fila.titulo,
      autor,
      tonalidadOriginal: fila.tonalidad_original,
      fuenteNumero: fila.fuente_numero,
      fuentePagina: fila.fuente_pagina,
      estado: normalizarEstado(fila.estado),
    }

    for (const vinculo of fila.canto_momentos) {
      const momento = vinculo.momentos_liturgicos
      if (!momento) continue
      const grupo = grupos.get(momento.codigo) ?? {
        codigo: momento.codigo,
        nombre: momento.nombre,
        orden: momento.orden,
        cantos: [] as CantoDeLista[],
        lugares: new Map<string, number | null>(),
      }
      grupo.cantos.push(canto)
      grupo.lugares.set(canto.id, vinculo.orden ?? null)
      grupos.set(momento.codigo, grupo)
    }
  }

  // Dentro de cada momento, el orden que dejó el director; lo no ordenado, por título.
  return [...grupos.values()]
    .sort((a, b) => a.orden - b.orden)
    .map(({ lugares, ...g }) => ({
      ...g,
      cantos: ordenarMomento(g.cantos.map((c) => ({ ...c, orden: lugares.get(c.id) ?? null }))).map(
        (c): CantoDeLista => ({
          id: c.id,
          titulo: c.titulo,
          autor: c.autor,
          tonalidadOriginal: c.tonalidadOriginal,
          fuenteNumero: c.fuenteNumero,
          fuentePagina: c.fuentePagina,
          estado: c.estado,
        })
      ),
    }))
}

/**
 * Lo que vale para esta PERSONA en todo el repertorio: si quiere ver los
 * acordes (H11) y con qué tamaño de letra lee (2026-10-17, antes era por canto).
 *
 * Sin fila devuelve los defaults de las columnas —acordes sí, 22 px—, que es el
 * caso de todo el mundo hasta que cambia algo. Ese vacío es legítimo y no se
 * confunde con falta de acceso: la política es `perfil_id = auth.uid()`, así que
 * nadie ve la de otro.
 */
export type PreferenciasDelPerfil = {
  mostrarAcordes: boolean
  tamanoLetra: number
  /** Si tocó «Aa» alguna vez (2026-11-25): el nivel Fácil respeta su elección. */
  tamanoElegido: boolean
  /** Las herramientas que prendió (2026-10-17). */
  herramientas: Herramienta[]
  /** La elección explícita de nivel; `null` = todavía no eligió. */
  nivelGuardado: NivelGuardado
  /** En Fácil, si quiere ver las lecturas que ya guardó el director. */
  mostrarLecturas: boolean
  /** 2026-12-25 · Una o dos columnas en pantallas anchas. */
  columnas: Columnas
  /**
   * 2026-12-27 · Los gestos de la fila del repertorio tal como se guardaron
   * (`null` = defecto). Los resuelve `gestoEfectivo` según el rol.
   */
  gestoDerecha: string | null
  gestoIzquierda: string | null
}

export async function preferenciasDelPerfil(): Promise<PreferenciasDelPerfil> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('preferencias_perfil')
    .select(
      'mostrar_acordes, tamano_letra, tamano_letra_elegido, herramientas, modo, mostrar_lecturas, columnas, gesto_derecha, gesto_izquierda'
    )
    .maybeSingle()

  // El píxel guardado —incluidos los 14–32 de la grilla vieja— se normaliza al
  // preset más cercano. La base no se migra: se lee siempre como un preset.
  const preset =
    typeof data?.tamano_letra === 'number'
      ? presetDePixeles(data.tamano_letra)
      : TAMANO_POR_DEFECTO

  const nivelGuardado: NivelGuardado = esNivelValido(data?.modo) ? data.modo : null

  return {
    mostrarAcordes: data?.mostrar_acordes ?? true,
    tamanoLetra: PIXELES[preset],
    tamanoElegido: data?.tamano_letra_elegido ?? false,
    herramientas: normalizarHerramientas(data?.herramientas),
    nivelGuardado,
    mostrarLecturas: data?.mostrar_lecturas ?? false,
    columnas: esColumnas(data?.columnas) ? data.columnas : 1,
    gestoDerecha: data?.gesto_derecha ?? null,
    gestoIzquierda: data?.gesto_izquierda ?? null,
  }
}

export type CantoCompleto = {
  id: string
  titulo: string
  autor: string | null
  cifrado: string
  tonalidadOriginal: string | null
  /**
   * Con su id, no solo el nombre: H17 propone un canto PARA UN MOMENTO, y sin
   * el id la pantalla tendría que volver a buscar el momento por su texto.
   */
  momentos: { id: string; nombre: string }[]
  /** H10. El miembro lo ve para saber que el canto todavía se está sacando. */
  estado: EstadoCanto
  fuenteTitulo: string | null
  /** Número en el cancionero impreso: es como el coro los busca de memoria. */
  fuenteNumero: number | null
  fuentePagina: number | null
  /** 2026-12-25 · Traste de la cejilla con que se toca (0 = sin cejilla). Lo pone quien dirige. */
  cejilla: number
  /** 2026-12-25 · Enlace https al audio o video de referencia; null = sin referencia. */
  referenciaUrl: string | null
}

/** Lo que cada persona guarda para leer UN canto (`preferencias_lectura`). */
export type PreferenciaLectura = {
  /** H3 · semitonos, -11..11. */
  transposicion: number
  /** 2026-12-25 · acordes básicos encendidos para este canto. */
  basico: boolean
}

/**
 * La preferencia PROPIA del usuario para leer un canto: transposición (H3) y
 * acordes básicos (2026-12-25).
 *
 * Son lo único que sigue siendo por canto: la voz no llega a ESE canto en ESE
 * tono, y ESE canto tiene acordes que todavía no sabes. El tamaño de letra pasó
 * a `preferenciasDelPerfil` el 2026-10-17, y la columna `tamano_letra` de esta
 * tabla quedó sin uso.
 *
 * Sin fila devuelve 0 y sin básico (el cifrado tal cual). Ese vacío es legítimo
 * y no se confunde con falta de acceso: nadie ve la preferencia de otro
 * (PRD §8.2).
 */
export async function obtenerPreferenciaLectura(cantoId: string): Promise<PreferenciaLectura> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('preferencias_lectura')
    .select('transposicion, basico')
    .eq('canto_id', cantoId)
    .maybeSingle()

  return { transposicion: data?.transposicion ?? 0, basico: data?.basico ?? false }
}

/**
 * Un canto por su id, o null si la RLS no lo dejó pasar.
 *
 * CERO FILAS NO ES UN ESTADO VACÍO: quien llame a esto tiene que distinguir
 * "no existe" de "no tienes acceso" (PRD §14). Por eso devuelve null y la ruta
 * decide el mensaje, en vez de dibujar una pantalla en blanco.
 */
export async function obtenerCanto(cantoId: string): Promise<CantoCompleto | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('cantos')
    .select(
      'id, titulo, cifrado, tonalidad_original, estado, fuente_titulo, fuente_numero, fuente_pagina, cejilla, referencia_url, autores(nombre), canto_momentos(momentos_liturgicos(id, nombre, orden))'
    )
    .eq('id', cantoId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  type FilaCantoCompleto = {
    id: string
    titulo: string
    cifrado: string
    tonalidad_original: string | null
    estado: string
    fuente_titulo: string | null
    fuente_numero: number | null
    fuente_pagina: number | null
    cejilla: number | null
    referencia_url: string | null
    autores: { nombre: string } | null
    canto_momentos: { momentos_liturgicos: { id: string; nombre: string; orden: number } | null }[]
  }

  const fila = data as unknown as FilaCantoCompleto

  return {
    id: fila.id,
    titulo: fila.titulo,
    autor: fila.autores?.nombre ?? null,
    cifrado: fila.cifrado,
    tonalidadOriginal: fila.tonalidad_original,
    estado: normalizarEstado(fila.estado),
    momentos: fila.canto_momentos
      .map((v) => v.momentos_liturgicos)
      .filter((m): m is { id: string; nombre: string; orden: number } => m !== null)
      .sort((a, b) => a.orden - b.orden)
      .map((m) => ({ id: m.id, nombre: m.nombre })),
    fuenteTitulo: fila.fuente_titulo,
    fuenteNumero: fila.fuente_numero,
    fuentePagina: fila.fuente_pagina,
    cejilla: fila.cejilla ?? 0,
    referenciaUrl: fila.referencia_url ?? null,
  }
}

/**
 * El catálogo de momentos y los autores que ya existen (H8).
 *
 * Los momentos alimentan el selector del formulario; los autores, la sugerencia
 * del campo de autor — para no ensuciar el catálogo global con variantes del
 * mismo nombre («Gabaráin» y «Cesáreo Gabaráin» serían dos).
 */
export async function catalogosParaEditar(): Promise<{
  momentos: { id: string; nombre: string; orden: number; celebracion: string | null }[]
  autores: string[]
}> {
  const supabase = await createClient()

  const [{ data: momentos, error: e1 }, { data: autores, error: e2 }] = await Promise.all([
    supabase.from('momentos_liturgicos').select('id, nombre, orden, celebracion').order('orden'),
    supabase.from('autores').select('nombre').order('nombre'),
  ])

  if (e1) throw e1
  if (e2) throw e2

  return {
    momentos: momentos ?? [],
    autores: (autores ?? []).map((a) => a.nombre as string),
  }
}

/** Un canto con lo que hace falta para volver a editarlo. */
export async function cantoParaEditar(cantoId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('cantos')
    .select(
      'id, titulo, cifrado, tonalidad_original, estado, fuente_titulo, fuente_numero, fuente_pagina, cejilla, referencia_url, autores(nombre), canto_momentos(momento_id)'
    )
    .eq('id', cantoId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  const autor = data.autores as unknown as { nombre: string } | null
  const momentos = (data.canto_momentos ?? []) as unknown as { momento_id: string }[]

  return {
    id: data.id,
    titulo: data.titulo,
    autorNombre: autor?.nombre ?? '',
    cifrado: data.cifrado,
    tonalidadOriginal: data.tonalidad_original ?? '',
    estado: normalizarEstado(data.estado),
    momentoIds: momentos.map((m) => m.momento_id),
    fuenteTitulo: data.fuente_titulo ?? '',
    fuenteNumero: data.fuente_numero ? String(data.fuente_numero) : '',
    fuentePagina: data.fuente_pagina ? String(data.fuente_pagina) : '',
    cejilla: (data.cejilla as number | null) ?? 0,
    referenciaUrl: (data.referencia_url as string | null) ?? null,
  }
}

/**
 * Los cantos que el director sacó de circulación, del más reciente al más viejo.
 *
 * Vive aparte de `repertorioPorMomento` y sin agrupar por momento a propósito:
 * esto no es repertorio, es una papelera con vuelta atrás. Agruparla por
 * Entrada / Comunión la haría parecer una segunda lista del coro.
 */
export async function cantosArchivados(coroId: string): Promise<CantoDeLista[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('cantos')
    .select('id, titulo, tonalidad_original, fuente_numero, fuente_pagina, estado, autores(nombre)')
    .eq('coro_id', coroId)
    .eq('estado', 'archivado')
    .order('updated_at', { ascending: false })

  if (error) throw error

  return (data ?? []).map((fila) => {
    const autor = fila.autores as unknown as { nombre: string } | null
    return {
      id: fila.id,
      titulo: fila.titulo,
      autor: autor?.nombre ?? null,
      tonalidadOriginal: fila.tonalidad_original,
      fuenteNumero: fila.fuente_numero,
      fuentePagina: fila.fuente_pagina,
      estado: normalizarEstado(fila.estado),
    }
  })
}

/**
 * En cuántas misas aparece este canto.
 *
 * Es el dato que la confirmación de archivar necesita para no ser una pregunta
 * vacía: «se cantó en 4 misas» es lo que hace que el director decida distinto
 * que ante «¿seguro?». Se cuenta al leer, nunca se guarda (innegociable 4).
 */
export async function vecesEnMisas(cantoId: string): Promise<number> {
  const supabase = await createClient()

  const { count, error } = await supabase
    .from('misa_cantos')
    .select('id', { count: 'exact', head: true })
    .eq('canto_id', cantoId)

  if (error) throw error
  return count ?? 0
}

/**
 * Cuántos cantos hay archivados en el coro.
 *
 * Cuenta con `head: true` —sin traer las filas— porque el pie del repertorio
 * solo necesita saber si ofrecer el enlace. Enlazar a una papelera vacía es
 * ruido en una pantalla que se mira de reojo.
 */
export async function contarArchivados(coroId: string): Promise<number> {
  const supabase = await createClient()

  const { count, error } = await supabase
    .from('cantos')
    .select('id', { count: 'exact', head: true })
    .eq('coro_id', coroId)
    .eq('estado', 'archivado')

  if (error) throw error
  return count ?? 0
}

export type CantoEncontrado = {
  id: string
  titulo: string
  autor: string | null
  fuenteNumero: number | null
  tonalidadOriginal: string | null
  /** El primer momento litúrgico del canto (por orden de la misa), o nulo. */
  momento: string | null
}

/**
 * La búsqueda de la cabecera, mientras se escribe (2026-10-17).
 *
 * Los mismos cantos y la misma regla que el repertorio (`coincideBusqueda`:
 * sin tildes, sin mayúsculas, y el número del cancionero exacto), pero una
 * lista plana y corta: es para encontrar uno y entrar, no para recorrer.
 * Primero los que EMPIEZAN con lo escrito, después los que lo contienen.
 */
export async function buscarCantos(coroId: string, termino: string, limite = 8): Promise<CantoEncontrado[]> {
  const aguja = normalizarBusqueda(termino)
  if (aguja === '') return []

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cantos')
    .select('id, titulo, tonalidad_original, fuente_numero, autores(nombre), canto_momentos(momentos_liturgicos(nombre, orden))')
    .eq('coro_id', coroId)
    .neq('estado', 'archivado')
    .order('titulo', { ascending: true })
  if (error) throw error

  type Fila = {
    id: string
    titulo: string
    tonalidad_original: string | null
    fuente_numero: number | null
    autores: { nombre: string } | null
    canto_momentos: { momentos_liturgicos: { nombre: string; orden: number } | null }[] | null
  }
  const encontrados = ((data ?? []) as unknown as Fila[])
    .filter((f) =>
      coincideBusqueda({ titulo: f.titulo, autor: f.autores?.nombre, numero: f.fuente_numero }, termino)
    )
    .map((f) => ({
      id: f.id,
      titulo: f.titulo,
      autor: f.autores?.nombre ?? null,
      fuenteNumero: f.fuente_numero,
      tonalidadOriginal: f.tonalidad_original,
      momento:
        (f.canto_momentos ?? [])
          .map((v) => v.momentos_liturgicos)
          .filter((m): m is { nombre: string; orden: number } => m !== null)
          .sort((a, b) => a.orden - b.orden)[0]?.nombre ?? null,
      empieza: normalizarBusqueda(f.titulo).startsWith(aguja) || String(f.fuente_numero) === aguja,
    }))

  return [...encontrados.filter((e) => e.empieza), ...encontrados.filter((e) => !e.empieza)]
    .slice(0, limite)
    .map((e) => ({
      id: e.id,
      titulo: e.titulo,
      autor: e.autor,
      fuenteNumero: e.fuenteNumero,
      tonalidadOriginal: e.tonalidadOriginal,
      momento: e.momento,
    }))
}

export type Momento = { codigo: string; nombre: string; orden: number }

/**
 * «Canciones» (2026-10-17): las del coro, UNA vez cada una, con los momentos
 * donde están y si tienen partitura publicada. Las archivadas no salen (tienen
 * su lista). Los filtros y las repetidas los decide el motor `catalogo`.
 */
export async function catalogoDelCoro(
  coroId: string,
  conPartitura: Map<string, { solistas: boolean }>
): Promise<{ canciones: CancionDeCatalogo[]; momentos: Momento[] }> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cantos')
    .select(
      'id, titulo, tonalidad_original, fuente_numero, fuente_pagina, estado, autores(nombre), canto_momentos(momentos_liturgicos(codigo, nombre, orden)), canto_celebracion(celebracion)'
    )
    .eq('coro_id', coroId)
    .neq('estado', 'archivado')
    .order('titulo', { ascending: true })
  if (error) throw error

  const momentos = new Map<string, Momento>()
  const canciones = ((data ?? []) as unknown as FilaCanto[]).map((fila) => {
    const suyos = fila.canto_momentos
      .map((v) => v.momentos_liturgicos)
      .filter((m): m is Momento => m !== null)
      .sort((a, b) => a.orden - b.orden)
    for (const m of suyos) momentos.set(m.codigo, m)
    return {
      id: fila.id,
      titulo: fila.titulo,
      autor: fila.autores?.nombre ?? null,
      tonalidadOriginal: fila.tonalidad_original,
      fuenteNumero: fila.fuente_numero,
      fuentePagina: fila.fuente_pagina,
      estado: normalizarEstado(fila.estado),
      momentos: suyos.map((m) => m.codigo),
      celebraciones: (fila.canto_celebracion ?? []).map((c) => c.celebracion),
      conPartitura: conPartitura.has(fila.id),
      conSolistas: conPartitura.get(fila.id)?.solistas ?? false,
    }
  })
  return { canciones, momentos: [...momentos.values()].sort((a, b) => a.orden - b.orden) }
}
