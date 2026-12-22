/**
 * Lista los comentarios con captura (tabla `feedback`) y baja sus capturas.
 * SOLO LECTURA: un `select` a la base y un `download` del bucket; no escribe,
 * no marca ni borra nada. Lo usa el skill `revisar-feedback`.
 *
 *   npm run feedback:pendiente -- --salida <carpeta fuera del repo> [--todos]
 *
 * Usa la clave de servicio (SUPABASE_SECRET_KEY), que se salta la RLS: por eso
 * las capturas, que pueden traer datos personales, se guardan SIEMPRE fuera del
 * repositorio (que es público). `--salida` es obligatorio y se rechaza si cae
 * dentro del directorio desde el que se corre.
 */
import { createClient } from '@supabase/supabase-js'
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, isAbsolute, basename, sep } from 'node:path'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SECRET = process.env.SUPABASE_SECRET_KEY
const BUCKET = 'feedback'

function salir(mensaje: string): never {
  console.error(mensaje)
  process.exit(1)
}

/** Ruta real aunque todavía no exista: resuelve el ancestro que sí existe y le suma el resto. */
function rutaReal(ruta: string): string {
  const absoluta = resolve(ruta)
  const resto: string[] = []
  let actual = absoluta
  while (!existsSync(actual)) {
    resto.unshift(basename(actual))
    const padre = dirname(actual)
    if (padre === actual) break
    actual = padre
  }
  return join(realpathSync(actual), ...resto)
}

function adentro(base: string, ruta: string): boolean {
  const r = relative(base, ruta)
  return r === '' || (r !== '..' && !r.startsWith('..' + sep) && !isAbsolute(r))
}

function leerArgumentos(argv: string[]): { salida: string; todos: boolean } {
  let salida: string | null = null
  let todos = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--todos') todos = true
    else if (a === '--salida') salida = argv[++i] ?? null
    else if (a.startsWith('--salida=')) salida = a.slice('--salida='.length)
    else salir(`Argumento desconocido: ${a}\nUso: --salida <carpeta fuera del repo> [--todos]`)
  }
  if (!salida) salir('Falta --salida <carpeta>. Tiene que estar fuera del repositorio.')
  const real = rutaReal(salida)
  if (adentro(rutaReal(process.cwd()), real)) {
    salir(`--salida (${real}) está dentro del repositorio: las capturas no se guardan ahí.`)
  }
  return { salida: real, todos }
}

const FECHA = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function fechaSantiago(iso: string): string {
  const p = Object.fromEntries(FECHA.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}`
}

function uno<T>(valor: unknown): T | null {
  if (Array.isArray(valor)) return (valor[0] as T | undefined) ?? null
  return (valor as T | null) ?? null
}

type Perfil = { nombre: string | null; rol: string | null; coro_acceso?: unknown } | null

function coroDe(perfil: Perfil): string {
  const accesos = (Array.isArray(perfil?.coro_acceso) ? perfil.coro_acceso : []) as {
    created_at: string | null
    coros: unknown
  }[]
  const primero = [...accesos].sort((a, b) =>
    String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))
  )[0]
  return uno<{ nombre: string }>(primero?.coros)?.nombre ?? '—'
}

/** Una línea, sin saltos: el texto del comentario es del usuario. */
function plano(texto: string, tope: number): string {
  const t = texto.replace(/\s+/g, ' ').trim()
  return t.length > tope ? t.slice(0, tope - 1) + '…' : t
}

async function main() {
  if (!URL || !SECRET) salir('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY (ver .env.example).')
  const { salida, todos } = leerArgumentos(process.argv.slice(2))

  const admin = createClient(URL, SECRET, { auth: { autoRefreshToken: false, persistSession: false } })

  let consulta = admin
    .from('feedback')
    .select(
      'id, tipo, texto, ruta, contexto, imagen, estado, revisado_en, created_at, perfiles(nombre, rol, coro_acceso(created_at, coros(nombre)))'
    )
    .order('created_at', { ascending: true })
  if (!todos) consulta = consulta.eq('estado', 'nuevo')
  const { data, error } = await consulta
  if (error) salir(`No se pudo leer feedback: ${error.message}`)

  const filas = data ?? []
  if (filas.length === 0) {
    console.log(todos ? 'No hay comentarios.' : 'No hay comentarios nuevos.')
    return
  }
  mkdirSync(salida, { recursive: true })

  const lineas: string[] = []
  const registros: unknown[] = []
  for (const [i, f] of filas.entries()) {
    const perfil = uno<NonNullable<Perfil>>(f.perfiles)
    let archivo = ''
    if (f.imagen) {
      const { data: blob, error: errImg } = await admin.storage.from(BUCKET).download(f.imagen as string)
      if (errImg || !blob) {
        archivo = `(no se pudo bajar: ${errImg?.message ?? 'sin datos'})`
      } else {
        archivo = join(salida, `${String(i + 1).padStart(2, '0')}-${f.id}.jpg`)
        writeFileSync(archivo, Buffer.from(await blob.arrayBuffer()))
      }
    }
    registros.push({
      n: i + 1,
      id: f.id,
      estado: f.estado,
      fecha: fechaSantiago(f.created_at as string),
      autor: perfil?.nombre ?? null,
      rol: perfil?.rol ?? null,
      coro: coroDe(perfil),
      tipo: f.tipo ?? null,
      ruta: f.ruta ?? null,
      contexto: f.contexto ?? {},
      texto: f.texto,
      captura: archivo || null,
    })
    lineas.push(
      [
        String(i + 1),
        fechaSantiago(f.created_at as string),
        perfil?.nombre ?? '—',
        coroDe(perfil),
        (f.tipo as string | null) ?? '—',
        (f.ruta as string | null) ?? '—',
        f.estado as string,
        archivo ? 'sí' : 'no',
        plano(f.texto as string, 80),
      ].join(' | ')
    )
  }

  console.log('# | fecha (Santiago) | autor | coro | tipo | ruta | estado | captura | texto')
  console.log(lineas.join('\n'))

  // El detalle completo (texto entero, contexto y ruta de cada captura), para leerlo con calma.
  const detalle = join(salida, 'feedback.json')
  writeFileSync(detalle, JSON.stringify(registros, null, 2))
  console.log(`\n${filas.length} comentario(s). Detalle completo: ${detalle}`)
  console.log(`Capturas en: ${salida}`)
}

main().catch((e) => salir(`Falló: ${e instanceof Error ? e.message : String(e)}`))
