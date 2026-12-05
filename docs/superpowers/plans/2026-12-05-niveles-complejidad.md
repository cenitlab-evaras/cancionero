# Niveles Fácil · Media · Alta — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar `simple`/`normal` por tres niveles de profundidad —Fácil, Media y Alta— con default por rol, cambio en Mi perfil y navegación que responde al nivel.

**Architecture:** El nivel es una preferencia de presentación guardada en `preferencias_perfil.modo` (tres valores nuevos) y resuelta por `nivelEfectivo` con el rol global, el rol local y la elección. La tarea (`mostrar_acordes`) y los permisos quedan aparte. La navegación, el menú, la lectura y un portón de superficies se derivan del nivel; el admin que dirige conserva el shell del coro y su acceso a Cuentas y coros.

**Tech Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Supabase · Tailwind 4 · vitest · Playwright headless.

**Spec:** `docs/superpowers/specs/2026-12-03-niveles-complejidad-design.md`

## Global Constraints

- Todo el código, comentarios y UI en español de Chile; tuteo en la interfaz.
- El nivel es presentación: no cambia la RLS, las capacidades ni la matriz de permisos.
- Motores puros en `lib/motores/` con su `.test.ts`; sin Supabase, red ni reloj.
- La migración es `supabase/migrations/20261203000000_niveles.sql`; reutiliza `modo`, mapea `simple→facil` y `normal→alta`, y se aplica antes del deploy.
- Admin sin coro: Alta fijo, sin control de nivel, shell `Cuentas y coros · Más`.
- Admin que dirige: shell del coro, niveles elegibles y `Cuentas y coros` siempre en «Más».
- La tarea Cantar / Cantar + instrumento se ofrece a cualquiera que lea; Fácil con instrumento muestra acordes y tono.
- Se conserva `Tus coros` en todos los niveles; no se toca multi-coro.
- 360 px sin scroll horizontal; objetivos de 44 px; contraste AA; `prefers-reduced-motion`.
- Cada commit termina con la línea `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

- **Admin que también dirige** (`rol=admin` + `rolLocal=director`): debe ver Hoy y la barra del coro, poder bajar a Fácil/Media y seguir llegando a Cuentas y coros desde Más; un admin sin coro, en cambio, queda en Alta fijo. La prueba vive en Task 1 y Task 5.
- **Miembro en Fácil sin misa programada**: la portada no puede quedar vacía; ofrece buscar y favoritas. La prueba vive en Task 5.
- **Una pantalla oculta abierta por URL en un nivel menor**: debe explicar el mínimo real y ofrecer subir, nunca redirigir en silencio. La prueba vive en Task 8.
- **Valores viejos de `modo` y la ventana de deploy**: un miembro con `normal` guardado debe quedar en Alta, no en Media; la app vieja no puede perder datos. La prueba de la migración vive en Task 1.
- **Lectura abierta desde un enlace sin origen en Fácil**: el ← debe volver a Mi misa, no a un catálogo bloqueado. La prueba vive en Task 7.

---

### Task 1: Migración y motor de niveles

**Files:**
- Create: `supabase/migrations/20261203000000_niveles.sql`
- Create: `lib/motores/nivel.ts`
- Test: `lib/motores/nivel.test.ts`
- Keep: `lib/motores/modo.ts` hasta Task 2 (nada lo importa todavía)

**Interfaces:**
- Produces:
  - `NIVELES: readonly ['facil', 'media', 'alta']`
  - `type Nivel = 'facil' | 'media' | 'alta'`
  - `type NivelGuardado = Nivel | null`
  - `esNivelValido(valor: string | null | undefined): valor is Nivel`
  - `nivelEfectivo({ rol, rolLocal, guardado }: { rol: Rol; rolLocal: RolLocal | null; guardado: NivelGuardado }): Nivel`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from 'vitest'
import { NIVELES, esNivelValido, nivelEfectivo } from './nivel'

describe('nivelEfectivo', () => {
  test('el admin sin coro siempre ve Alta, aunque haya elegido otra', () => {
    expect(nivelEfectivo({ rol: 'admin', rolLocal: null, guardado: 'facil' })).toBe('alta')
  })

  test('el admin que dirige usa su elección; sin elección, Alta', () => {
    expect(nivelEfectivo({ rol: 'admin', rolLocal: 'director', guardado: 'media' })).toBe('media')
    expect(nivelEfectivo({ rol: 'admin', rolLocal: 'director', guardado: null })).toBe('alta')
  })

  test('el director sin elección ve Alta; con elección, la suya', () => {
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: 'director', guardado: null })).toBe('alta')
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: 'director', guardado: 'facil' })).toBe('facil')
  })

  test('el miembro sin elección ve Fácil; con elección, la suya', () => {
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: 'miembro', guardado: null })).toBe('facil')
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: 'miembro', guardado: 'alta' })).toBe('alta')
  })

  test('un usuario sin coro sin elección ve Media', () => {
    expect(nivelEfectivo({ rol: 'usuario', rolLocal: null, guardado: null })).toBe('media')
  })

  test('solo los tres valores nuevos son niveles', () => {
    expect(NIVELES).toEqual(['facil', 'media', 'alta'])
    expect(esNivelValido('facil')).toBe(true)
    expect(esNivelValido('simple')).toBe(false)
    expect(esNivelValido(null)).toBe(false)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/motores/nivel.test.ts`
Expected: FAIL; no se puede resolver `./nivel`.

- [ ] **Step 3: Create `lib/motores/nivel.ts`**

```ts
import type { Rol, RolLocal } from '@/lib/permisos'

export const NIVELES = ['facil', 'media', 'alta'] as const
export type Nivel = (typeof NIVELES)[number]
export type NivelGuardado = Nivel | null

export function esNivelValido(valor: string | null | undefined): valor is Nivel {
  return valor === 'facil' || valor === 'media' || valor === 'alta'
}

export function nivelEfectivo({
  rol,
  rolLocal,
  guardado,
}: {
  rol: Rol
  rolLocal: RolLocal | null
  guardado: NivelGuardado
}): Nivel {
  // El admin sin coro no tiene control para deshacer una elección y su
  // superficie es la instalación: su nivel es Alta fijo.
  if (rol === 'admin' && rolLocal === null) return 'alta'
  if (guardado) return guardado
  if (rol === 'admin') return 'alta'
  if (rolLocal === 'director') return 'alta'
  if (rolLocal === 'miembro') return 'facil'
  return 'media'
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/motores/nivel.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 5: Create the migration**

```sql
-- 2026-12-03 · Niveles de profundidad: Fácil, Media, Alta.
--
-- Reemplaza los dos valores de `modo` sin columna nueva. Un miembro que había
-- elegido `normal` espera la app completa: normal → alta conserva esa promesa;
-- simple → facil conserva la elección de quien quería lo mínimo.

alter table public.preferencias_perfil
  drop constraint if exists preferencias_perfil_modo_check;

update public.preferencias_perfil
   set modo = case modo
                when 'simple' then 'facil'
                when 'normal' then 'alta'
                else modo
              end
 where modo in ('simple', 'normal');

alter table public.preferencias_perfil
  add constraint preferencias_perfil_modo_check
  check (modo is null or modo in ('facil', 'media', 'alta'));

comment on column public.preferencias_perfil.modo is
  'Nivel de profundidad elegido (2026-12-03): facil, media, alta. null = todavía no eligió; el nivel efectivo lo resuelve nivelEfectivo con su rol.';
```

- [ ] **Step 6: Apply the migration to the local database**

Run:

```bash
docker exec -i supabase_db_cantoral psql -U postgres -d postgres \
  < supabase/migrations/20261203000000_niveles.sql
```

Expected: `ALTER TABLE`, `UPDATE`, `ALTER TABLE`, `COMMENT`.

- [ ] **Step 7: Verify the constraint and the data**

Run:

```bash
docker exec supabase_db_cantoral psql -U postgres -d postgres -t -A -c \
  "select pg_get_constraintdef(oid) from pg_constraint where conname = 'preferencias_perfil_modo_check';"
```

Expected: the definition contains `modo IS NULL OR modo = ANY (ARRAY['facil', 'media', 'alta'])`.

Run:

```bash
docker exec supabase_db_cantoral psql -U postgres -d postgres -t -A -c \
  "select coalesce(modo,'∅'), count(*) from public.preferencias_perfil group by 1;"
```

Expected: no row with `simple` or `normal`.

- [ ] **Step 8: Commit**

```bash
git add supabase/migrations/20261203000000_niveles.sql lib/motores/nivel.ts lib/motores/nivel.test.ts
git commit -m "feat: motor y migración de niveles facil media alta"
```

---

### Task 2: Sesión, preferencias y renombre mecánico

Esta tarea conecta el nivel en todo el código **sin cambiar todavía la experiencia**:
`facil` se comporta como el viejo `simple`; `media` y `alta`, como el viejo
`normal`.

**Files:**
- Modify: `lib/sesion.ts`, `lib/datos/repertorio.ts`, `lib/motores/tamano-letra.ts`, `lib/motores/tamano-letra.test.ts`
- Rename: `app/mas/boton-modo.tsx` → `app/mas/boton-nivel.tsx`
- Modify: `app/mas/acciones.ts`, `app/mas/page.tsx`, `app/componentes/tarjeta-tarea.tsx`
- Modify: `app/mi-misa.tsx`, `app/mi-perfil/page.tsx`, `app/componentes/cabecera.tsx`, `app/componentes/barra-nav.tsx`, `app/page.tsx`
- Modify: `app/misas/[id]/page.tsx`, `app/misas/[id]/[filaId]/page.tsx`, `app/repertorio/[cantoId]/page.tsx`
- Delete: `lib/motores/modo.ts`, `lib/motores/modo.test.ts`

**Interfaces:**
- Consumes: `Nivel`, `NivelGuardado`, `nivelEfectivo`, `esNivelValido` de Task 1.
- Produces:
  - `SesionCantoral.nivel: Nivel`
  - `PreferenciasDelPerfil.nivelGuardado: NivelGuardado`
  - `tamanoDeLectura(nivel: Nivel, guardado: number, elegido: boolean): number`
  - `guardarNivel(raw: unknown): Promise<{ ok: true } | { ok: false; error: string }>`
  - `BotonNivel({ nivel, texto }: { nivel: Nivel; texto: string })`

- [ ] **Step 1: Update the failing `tamanoDeLectura` test**

Replace the last test in `lib/motores/tamano-letra.test.ts` with:

```ts
  test('Fácil sin elección usa Grande; Media y Alta respetan lo guardado', () => {
    expect(tamanoDeLectura('facil', 22, false)).toBe(28)
    expect(tamanoDeLectura('facil', 18, true)).toBe(18)
    expect(tamanoDeLectura('media', 22, false)).toBe(22)
    expect(tamanoDeLectura('alta', 18, true)).toBe(18)
  })
```

Run: `npx vitest run lib/motores/tamano-letra.test.ts`
Expected: FAIL; `'facil'` no es un `Modo`.

- [ ] **Step 2: Update `lib/motores/tamano-letra.ts`**

Change the import to `import type { Nivel } from './nivel'` and the signature to
`tamanoDeLectura(nivel: Nivel, guardado: number, elegido: boolean): number`;
the body returns `PIXELES.grande` when `nivel === 'facil' && !elegido`, else
`guardado`.

Run: `npx vitest run lib/motores/tamano-letra.test.ts`
Expected: PASS.

- [ ] **Step 3: Update `lib/sesion.ts`**

Replace the `modo` import with `nivelEfectivo, esNivelValido, type Nivel, type NivelGuardado`.
In `SesionCantoral`, replace `modo: Modo` with `nivel: Nivel`.
In `obtenerSesion`, normalize `preferencias_perfil.modo` with
`esNivelValido(guardadoCrudo) ? guardadoCrudo : null`, name it `nivelGuardado`,
and return `nivel: nivelEfectivo({ rol, rolLocal: coroActivo?.rolLocal ?? null, guardado: nivelGuardado })`.

- [ ] **Step 4: Update `lib/datos/repertorio.ts`**

Import `type NivelGuardado` and `esNivelValido` from `@/lib/motores/nivel`.
Rename `PreferenciasDelPerfil.modoGuardado` to `nivelGuardado: NivelGuardado`;
read `modo` with `esNivelValido(data?.modo) ? data.modo : null`; return it.
Update the comments that say «modo simple».

- [ ] **Step 5: Update the actions**

In `app/mas/acciones.ts`:

```ts
const EntradaNivel = z.object({ nivel: z.enum(['facil', 'media', 'alta']) })

export async function guardarNivel(
  raw: unknown
): Promise<{ ok: true } | { ok: false; error: string }> {
  // misma validación de sesión y capacidad que guardarModo
  // upsert { perfil_id, modo: nivel, updated_at }
  // revalidatePath('/', 'layout')
}
```

`guardarTarea` keeps `EntradaTarea` (`leer`/`tocar`) but writes `modo: 'facil'`
instead of `'simple'`. Remove `guardarModo` and its `Entrada`.
`guardarMostrarLecturas` no cambia.

- [ ] **Step 6: Rename the toggle component and update callers**

Move `app/mas/boton-modo.tsx` to `app/mas/boton-nivel.tsx`; rename the component
to `BotonNivel`, import `guardarNivel`, accept `{ nivel: Nivel; texto: string }`,
and call `guardarNivel({ nivel })`.
In `app/mas/page.tsx`, import `BotonNivel`; in the simple branch use
`<BotonNivel nivel="alta" texto="Volver a Normal" />`; in the normal branch use
`<BotonNivel nivel="facil" texto="Modo simple" />`.
In `app/componentes/tarjeta-tarea.tsx`, import `guardarNivel`, type
`NivelGuardado`, change `verTodo` to `guardarNivel({ nivel: 'alta' })`, and
change the prop type to `guardado: NivelGuardado`.
In `app/mi-misa.tsx`, pass `guardado={prefs.nivelGuardado}`.

- [ ] **Step 7: Update every remaining `sesion.modo` / `modoGuardado`**

- `app/componentes/cabecera.tsx`: `sesion.nivel !== 'facil'`.
- `app/componentes/barra-nav.tsx`: `sesion.nivel === 'facil'`.
- `app/page.tsx`: `sesion.nivel === 'facil'` (la portada sigue igual hasta Task 3).
- `app/mi-perfil/page.tsx`: no usa `modoGuardado`; deja `TareaLectura` solo para
  `rolLocal === 'miembro'` hasta Task 4.
- `app/repertorio/[cantoId]/page.tsx`: `const facil = sesion.nivel === 'facil'`;
  reemplaza `simple` por `facil`; `tamanoDeLectura(sesion.nivel, ...)`.
- `app/misas/[id]/page.tsx` y `app/misas/[id]/[filaId]/page.tsx`: igual,
  `const facil = sesion.nivel === 'facil'` y `tamanoDeLectura(sesion.nivel, ...)`.
- `app/mas/page.tsx`: `if (sesion.nivel === 'facil')`.
- Delete `lib/motores/modo.ts` y `lib/motores/modo.test.ts`; ningún import debe
  quedar.

- [ ] **Step 8: Run the suite, types and lint**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: PASS; 0 errores.

- [ ] **Step 9: Commit**

```bash
git add -A app lib
git commit -m "refactor: conectar niveles en sesión preferencias y lectura"
```

---

### Task 3: Portada por rol y etiqueta de la barra

**Files:**
- Modify: `lib/permisos.ts`, `lib/permisos.test.ts`
- Modify: `app/page.tsx`, `app/componentes/barra-nav.tsx`
- Modify: `app/esperando-aprobacion/page.tsx` (solo la llamada actualizada)

**Interfaces:**
- Produces: `rutaInicial(sujeto: Sujeto, tieneCoro: boolean): string`
- Consumes: `nivel` de la sesión.

- [ ] **Step 1: Update the failing `rutaInicial` tests**

Replace the `rutaInicial` describe in `lib/permisos.test.ts` with:

```ts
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
```

Run: `npx vitest run lib/permisos.test.ts`
Expected: FAIL; los destinos viejos.

- [ ] **Step 2: Implement `rutaInicial`**

```ts
export function rutaInicial(sujeto: Sujeto, tieneCoro: boolean): string {
  if (!sujeto.aprobado) return '/esperando-aprobacion'
  if (sujeto.rol === 'admin') return tieneCoro ? '/' : '/admin/perfiles'
  // Solo un rol reconocido entra al coro; un `externo` con vínculo residual
  // no se cuela en `/` (design: rol desconocido → portón).
  if (sujeto.rol === 'usuario') return tieneCoro ? '/' : '/coros'
  return '/esperando-aprobacion'
}
```

Run the test. Expected: PASS.

- [ ] **Step 3: Repartir la portada en `app/page.tsx`**

Replace the old block with:

```ts
const destino = rutaInicial(sesion.sujeto, !!sesion.coroActivo)
if (destino !== '/') redirect(destino)
if (!sesion.coroActivo) redirect('/coros')
if (sesion.sujeto.rolLocal === 'miembro') return <MiMisa sesion={sesion} />
```

The rest of the function (the director `Hoy`) stays. Update the comments that
say `modo simple`.

- [ ] **Step 4: Label the home destination by role**

In `app/componentes/barra-nav.tsx`, change the normal home push from
`texto: 'Inicio'` to
`texto: sesion.sujeto.rolLocal === 'miembro' ? 'Mi misa' : 'Hoy'`.
The simple branch already says `Mi misa`.

- [ ] **Step 5: Verify with Playwright**

Run the app (`npm run dev -- -p 3002`) and check at 360 px:

- `musico@cantoral.local` → `/` muestra «Mi misa»; barra «Mi misa».
- `director@cantoral.local` → `/` muestra «Hoy»; barra «Hoy».
- `admin@cantoral.local` (con coro del seed) → `/` muestra «Hoy»; barra «Hoy».
- Un admin sin coro → `/admin/perfiles`; barra «Cuentas y coros».
- Un usuario aprobado sin coro → `/coros`.

Expected: 0 errores de consola, sin scroll horizontal.

- [ ] **Step 6: Run the suite and commit**

```bash
npm test && npx tsc --noEmit && npm run lint
git add lib/permisos.ts lib/permisos.test.ts app/page.tsx app/componentes/barra-nav.tsx app/esperando-aprobacion/page.tsx
git commit -m "feat: portada por rol y etiqueta Hoy Mi misa"
```

---

### Task 4: Selector de nivel, tarea para lectores y lecturas en Mi perfil

**Files:**
- Create: `app/mi-perfil/selector-nivel.tsx`
- Move: `app/mas/interruptor-lecturas.tsx` → `app/mi-perfil/interruptor-lecturas.tsx`
- Modify: `app/mi-perfil/page.tsx`, `app/mas/page.tsx`

**Interfaces:**
- Consumes: `Nivel`, `NIVELES`, `SesionCantoral.nivel`, `guardarNivel`, `preferenciasDelPerfil().mostrarLecturas`.
- Produces: `SelectorNivel({ nivel }: { nivel: Nivel })`.

- [ ] **Step 1: Create `app/mi-perfil/selector-nivel.tsx`**

Client component with the `TamanoLetra` pattern (`useOptimistic`,
`useTransition`, `router.refresh`). Copy exacto:

- `<TituloSeccion id="titulo-nivel">Nivel de detalle</TituloSeccion>`
- Description: «Fácil es solo lo necesario para cantar; Alta muestra todas las herramientas del rol.»
- Three buttons with `aria-pressed`; labels `Fácil`, `Media`, `Alta`; each
  `min-h-11`, `flex-wrap`.
- On click: `guardarNivel({ nivel })`; on error, `role="status"` with the message.

- [ ] **Step 2: Move the readings switch**

Move `app/mas/interruptor-lecturas.tsx` to
`app/mi-perfil/interruptor-lecturas.tsx`; update its import of
`guardarMostrarLecturas` if needed (the path to `app/mas/acciones` remains valid;
use the alias).

- [ ] **Step 3: Compose Mi perfil**

In `app/mi-perfil/page.tsx`:

```ts
const conCoro = !!sesion.coroActivo
const puedeGuardar = puede(sesion.sujeto, 'guardar_preferencia_propia')
const controlNivel = conCoro && puedeGuardar ? <SelectorNivel nivel={sesion.nivel} /> : null
const tarea = conCoro && puedeGuardar && puede(sesion.sujeto, 'ver_repertorio')
  ? <TareaLectura mostrarAcordes={preferencias.mostrarAcordes} />
  : null
const lecturas = conCoro && puedeGuardar && sesion.sujeto.rolLocal === 'miembro'
  ? <InterruptorLecturas prendido={preferencias.mostrarLecturas} />
  : null
```

Render `{tamano}{controlNivel}{tarea}{lecturas}` in the no-ficha and full
branches. The no-coro branch keeps only `{tamano}` (no level, task or readings).
Update the obsolete comment about «el director siempre ve normal».

- [ ] **Step 4: Remove the readings switch from «Más»**

In `app/mas/page.tsx`, remove the `InterruptorLecturas` import and its use in
the simple branch; remove the `preferenciasDelPerfil` import if it is no longer
used there. Keep `BotonNivel` until Task 6.

- [ ] **Step 5: Verify with Playwright**

At 360 px:

- Miembro: Mi perfil muestra «Nivel de detalle», «Cantar» y «Lecturas del domingo».
- Director: muestra «Nivel de detalle» y «Cantar»; no Lecturas.
- Admin con coro: muestra «Nivel de detalle» y «Cantar»; no Lecturas.
- Admin sin coro: no muestra nivel, tarea ni lecturas.
- Cambiar de Fácil a Media persiste tras recargar.

Expected: 0 errores de consola.

- [ ] **Step 6: Run the suite and commit**

```bash
npm test && npx tsc --noEmit && npm run lint
git add app/mi-perfil app/mas
git commit -m "feat: selector de nivel y preferencias en Mi perfil"
```

---

### Task 5: Barra por nivel, Buscar y retorno al origen

**Files:**
- Modify: `app/componentes/barra-nav.tsx`
- Create: `app/buscar/page.tsx`
- Modify: `app/mi-misa.tsx` (enlace «Buscar un canto» en Fácil sin misa)
- Modify: `lib/motores/volver.ts`, `lib/motores/volver.test.ts`
- Modify: `app/repertorio/[cantoId]/page.tsx` (la llamada al retorno)

**Interfaces:**
- Produces: `volverDeLectura(desde: string | undefined, nivel: Nivel, rolLocal: 'miembro' | 'director', q?: string): { href: string; etiqueta: string }`.
- `BuscarPage({ searchParams }: { searchParams: Promise<{ q?: string }> })`.

- [ ] **Step 1: Update the failing `volverDeLectura` tests**

```ts
test('en Fácil, un miembro sin origen vuelve a Mi misa', () => {
  expect(volverDeLectura(undefined, 'facil', 'miembro')).toEqual({
    href: '/',
    etiqueta: 'Volver a Mi misa',
  })
})

test('en Fácil, un director sin origen vuelve a Hoy', () => {
  expect(volverDeLectura(undefined, 'facil', 'director')).toEqual({
    href: '/',
    etiqueta: 'Volver a Hoy',
  })
})

test('en Media y Alta, sin origen, vuelve a las canciones', () => {
  expect(volverDeLectura(undefined, 'media', 'miembro')).toEqual({
    href: '/repertorio',
    etiqueta: 'Volver a las canciones',
  })
  expect(volverDeLectura(undefined, 'alta', 'director').href).toBe('/repertorio')
})

test('vuelve a la búsqueda', () => {
  expect(volverDeLectura('buscar', 'facil', 'miembro')).toEqual({
    href: '/buscar',
    etiqueta: 'Volver a la búsqueda',
  })
})

test('la búsqueda vuelve con su término', () => {
  expect(volverDeLectura('buscar', 'facil', 'miembro', 'jard')).toEqual({
    href: '/buscar?q=jard',
    etiqueta: 'Volver a la búsqueda',
  })
})

test('favoritas vuelve con su término, codificado', () => {
  expect(volverDeLectura('favoritas', 'alta', 'miembro', 'a b')).toEqual({
    href: '/favoritas?q=a%20b',
    etiqueta: 'Volver a tus favoritas',
  })
})

test('sin término, la búsqueda y favoritas vuelven a su URL simple', () => {
  expect(volverDeLectura('buscar', 'facil', 'miembro', undefined).href).toBe('/buscar')
  expect(volverDeLectura('buscar', 'facil', 'miembro', '').href).toBe('/buscar')
  expect(volverDeLectura('favoritas', 'facil', 'miembro', undefined).href).toBe('/favoritas')
  expect(volverDeLectura('favoritas', 'facil', 'miembro', '').href).toBe('/favoritas')
})
```

Update the existing calls to pass a `nivel` (`'alta'` for the old defaults).

Run: `npx vitest run lib/motores/volver.test.ts`
Expected: FAIL; la firma no acepta el nivel.

- [ ] **Step 2: Implement the new `volverDeLectura`**

Add `case 'buscar'`; for the default, return `/` with «Volver a Mi misa» cuando
`nivel === 'facil'` y `rolLocal === 'miembro'`, `/` con «Volver a Hoy» cuando
`nivel === 'facil'` y `rolLocal === 'director'`, y `/repertorio` con «Volver a
las canciones» en Media y Alta.

- [ ] **Step 3: Update the reading call**

In `app/repertorio/[cantoId]/page.tsx`, read `desde` and `q` from `searchParams` and
call `volverDeLectura(desde, sesion.nivel, sesion.sujeto.rolLocal === 'director' ? 'director' : 'miembro', q)`.

- [ ] **Step 4: Rewrite the bar matrix**

In `app/componentes/barra-nav.tsx`:

- Admin sin coro: se conserva la barra actual (`Cuentas y coros · Más`).
- `const esMiembro = sesion.sujeto.rolLocal === 'miembro'`.
- `const esFacil = sesion.nivel === 'facil'`.
- `const home = { href: '/', texto: esMiembro ? 'Mi misa' : 'Hoy', icono: <IconoInicio />, exacto: true }`.
- Miembro Fácil: `home`, `Buscar` (`/buscar`, `IconoBuscar`), `Más`.
- Miembro Media/Alta: `home`, `Canciones` (`/repertorio`), `Misas`, `Más`.
- Director/admin con coro Fácil: `home`, `Misas`, `Más`.
- Director/admin con coro Media/Alta: `home`, `Canciones`, `Misas`, `Más`.
- `Más` conserva `tambien` con `/favoritas`, `/mi-perfil`, `/coros`,
  `/historial`, `/sugerencias`, `/coro`, `/admin`, `/herramientas`; agrega
  `/buscar` solo cuando `Buscar` NO es destino de primer nivel (es decir, salvo
  `esMiembro && esFacil`), para no marcar dos pestañas.
- Un usuario sin coro conserva el fallback actual (solo `Más`).

- [ ] **Step 5: Create `app/buscar/page.tsx`**

Server component:

- `obtenerSesion`; redirect a `/entrar`; aprobación a `/esperando-aprobacion`.
- Sin coro: `Cabecera` y un vacío legítimo («Necesitas pertenecer a un coro para buscar»).
- `const q = ((await searchParams).q ?? '').trim()`.
- `const [ancladas, resultados] = await Promise.all([favoritosDelCoro(coro.id), q ? buscarCantos(coro.id, q, 20) : []])`.
- `Cabecera sesion={sesion} buscador={false}`; `<h1>Buscar un canto</h1>`; form
  `action="/buscar"` with `input type="search" name="q" defaultValue={q}` and a
  `Buscar` button; results as `Link href={/repertorio/${c.id}?desde=buscar&q=${encodeURIComponent(q)}}` plus
  `BotonFavorito` (the same as Favoritas); empty text
  «Ningún canto con «q». Prueba con otra palabra o con el número del cancionero.»
- In `app/favoritas/page.tsx`, the search-result links add the same `&q=${encodeURIComponent(q)}`.
- `metadata = { title: 'Buscar · Cantoral' }`.
- No back arrow: es destino de primer nivel.

- [ ] **Step 6: Add the search link to Mi misa**

In `app/mi-misa.tsx`, when `sesion.nivel === 'facil'` and there is no `misa`,
render a `Link href="/buscar"` with `IconoBuscar` and the text **Buscar un
canto** above `EnlaceFavoritas`. (With a misa, the bar's `Buscar` already
exists.)

- [ ] **Step 7: Verify with Playwright**

- Miembro Fácil: barra `Mi misa · Buscar · Más`; `/buscar?q=jard` devuelve «Abre
  tu jardín»; abrirlo y volver regresa a `/buscar`.
- Miembro Media/Alta: barra `Mi misa · Canciones · Misas · Más`.
- Director Fácil: `Hoy · Misas · Más`; Media/Alta: `Hoy · Canciones · Misas · Más`.
- Admin con coro: barra del director; admin sin coro: `Cuentas y coros · Más`.
- Búsqueda de cabecera: oculta en Fácil, visible en Media/Alta.

- [ ] **Step 8: Run the suite and commit**

```bash
npm test && npx tsc --noEmit && npm run lint
git add app/componentes/barra-nav.tsx app/buscar app/mi-misa.tsx lib/motores/volver.ts lib/motores/volver.test.ts app/repertorio/[cantoId]/page.tsx
git commit -m "feat: barra por nivel y pantalla Buscar"
```

---

### Task 6: Menú «Más» por nivel

**Files:**
- Modify: `app/mas/page.tsx`
- Delete: `app/mas/boton-nivel.tsx` (ya no hay interruptor; el nivel vive en Mi perfil)
- Reuse: `app/mas/opciones.tsx` (soporta `filas` y `secciones`)

**Interfaces:**
- Consumes: `sesion.nivel`, `sesion.coros`, `puede`, `sesion.sujeto.rolLocal`.
- No produce firmas nuevas.

- [ ] **Step 1: Rewrite the menu with the level matrix**

Use `const nivel = sesion.nivel` and these lists:

- **Miembro Fácil y Media** (`filas`): `Tus favoritas` (si `ver_repertorio`),
  `Mi perfil`, `Tus coros` (si `coros.length > 1`). `acciones` solo
  `<SelectorTema/>`; sin `InterruptorLecturas` ni `BotonNivel`.
- **Miembro Alta** (`secciones`): «El coro» (Historial, Sugerencias),
  «Tu cuenta» (Tus favoritas, Mi perfil, Herramientas), «Tus coros» dentro de
  «El coro»; `acciones` `<SelectorTema/>`.
- **Director Fácil** (`filas`): `Mi perfil`, `Tus coros` (si >1).
- **Director Media** (`filas`): `Miembros`, `Tus favoritas`, `Mi perfil`,
  `Tus coros` (si >1).
- **Director Alta** (`secciones`): grupos actuales completos.
- **Admin que dirige**: como su nivel de director, más `Cuentas y coros` (en
  «Administración» al Alta; en una fila al final en Fácil/Media), siempre.
- **Admin sin coro**: `Mi perfil`; sin nivel; `Cuentas y coros` está en la barra.

Keep the `BotonSalir`, the email `arriba`, and the theme selector. Remove the
`BotonNivel` import and the `preferenciasDelPerfil` import if unused.

- [ ] **Step 2: Verify with Playwright at 360 px**

- Miembro Fácil: Tus favoritas, Mi perfil; sin Historial/Sugerencias/Herramientas.
- Miembro Media: igual que Fácil.
- Miembro Alta: Historial, Sugerencias, Herramientas.
- Director Fácil: solo Mi perfil (+ Tus coros si aplica).
- Director Media: Miembros, Tus favoritas, Mi perfil.
- Director Alta: todo.
- Admin que dirige en Fácil: Mi perfil + Cuentas y coros.
- Sin «Volver a Normal» ni «Modo simple» en ninguna pantalla.

- [ ] **Step 3: Run the suite and commit**

```bash
npm test && npx tsc --noEmit && npm run lint
git add app/mas
git commit -m "feat: menú Más por nivel y sin interruptor de modo"
```

---

### Task 7: Profundidad de lectura y retorno

**Files:**
- Modify: `app/repertorio/[cantoId]/page.tsx`
- Modify: `app/misas/[id]/[filaId]/page.tsx`
- Modify: `app/misas/[id]/page.tsx` (solo el nombre de la variable `simple` y las sugerencias)
- Modify: `app/mi-misa.tsx` (tamaño de las lecturas con `tamanoDeLectura`)

**Interfaces:**
- Consumes: `sesion.nivel`, `perfil.mostrarAcordes`, `tamanoDeLectura`, `volverDeLectura(desde, nivel, rolLocal)`.

- [ ] **Step 1: Split the depth flags in the song reading**

In `app/repertorio/[cantoId]/page.tsx`:

```ts
const facil = sesion.nivel === 'facil'
const alta = sesion.nivel === 'alta'
const mostrarAcordes = perfil.mostrarAcordes
const herramientasLectura = facil
  ? { ...herramientas, latina: false, quienCanta: false, resaltarMiCuerda: false, miCuerda: null, marcar: null, darTono: false }
  : { ...herramientas, marcar: alta ? herramientas.marcar : null }
```

- [ ] **Step 2: Gate the reading pieces**

- `PestanasCanto` (`Ensayar`): `partitura && !facil`.
- `darTono` in the metadata line: `!facil && herramientas.darTono`.
- `ZonaAcordes` drag: `alta && puede(editar_canto)`.
- `diagramas` / `HojaDiagramas`: `!facil` (Media y Alta; la hoja solo si hay
  acordes). `CorregirAcorde` (corregir el acorde) es solo Alta:
  `alta && puede(editar_canto)`; Media ve los diagramas y nada más.
- `Sobre este canto`: `!facil`; dentro:
  - procedencia y tesitura: Media y Alta;
  - `HistorialDelCanto`, versiones, `Sugerir`, `MarcarQuienCanta` y «Editar»:
    solo `alta`;
  - el resumen `correcciones · estreno` del `summary`: solo `alta`; en Media el
    summary dice solo «Sobre este canto».
- Panel: `SoloLetra` y `Notacion` con `!facil`; `HerramientaDelPanel` «Editar el
  canto» con `alta && puede(editar_canto)`; `Controles` recibe `simple={facil}`;
  `PanelLectura mostrarTono={mostrarAcordes}`.
- El aviso «Este canto no tiene acordes escritos» sigue si `mostrarAcordes`.

- [ ] **Step 3: Fix the Mass execution reading**

In `app/misas/[id]/[filaId]/page.tsx`:

- `const facil = sesion.nivel === 'facil'`; `const alta = sesion.nivel === 'alta'`.
- `const mostrarAcordes = perfil.mostrarAcordes` (Fácil con instrumento muestra
  cifrado; la tarea no depende del nivel).
- `tamanoDeLectura(sesion.nivel, ...)`.
- `herramientasLectura` igual que en la lectura del canto (Fácil apaga; Media y
  Alta usan las herramientas; `marcar` solo Alta).
- `BotonAcordes`, `darTono`, `Pestanas`/Ensayar, `Notacion`: `!facil`; «Editar
  el canto» no aplica en la ejecución.
- `PanelLectura mostrarTono={mostrarAcordes}`; `Controles simple={facil}`.

In `app/misas/[id]/page.tsx`, rename `simple` to `facil`; las sugerencias de la
misa se consultan y muestran con `!facil` (el director en Fácil sigue viendo el
armado, pero no la capa de sugerencias).

- [ ] **Step 4: Alinear el tamaño de las lecturas en Mi misa**

In `app/mi-misa.tsx`, import `tamanoDeLectura` and pass it to `BloqueLecturas`:

```tsx
tamanoLetra={tamanoDeLectura(sesion.nivel, prefs.tamanoLetra, prefs.tamanoElegido)}
```

Expected: Fácil sin «Aa» → 28 px; Media y Alta → el tamaño guardado; la misma
regla que «La misa» (cierra el Minor del review de Task 2).

- [ ] **Step 5: Verify with Playwright**

- Miembro con tarea Cantar, Fácil: lectura sin acordes, sin «Sobre este canto»,
  sin diagramas, sin Ensayar; ← a Mi misa si abrió sin origen.
- Miembro con Cantar + instrumento, Fácil: acordes y tono; sin láminas ni
  herramientas; el ← a Mi misa.
- Miembro Media: acordes, diagramas, Ensayar, procedencia; sin historial,
  versiones, sugerencias ni editar.
- Director Alta: editar, historial, versiones, sugerencias, arrastrar.
- Ejecución de misa: Fácil con instrumento muestra acordes; Media/Alta muestran
  herramientas y diagramas.

- [ ] **Step 6: Run the suite and commit**

```bash
npm test && npx tsc --noEmit && npm run lint
git add app/repertorio/[cantoId]/page.tsx app/misas/[id]/page.tsx app/misas/[id]/[filaId]/page.tsx app/mi-misa.tsx
git commit -m "feat: profundidad de lectura por nivel"
```

---

### Task 8: Portón de nivel y superficies

**Files:**
- Create: `lib/motores/nivel-rutas.ts`, `lib/motores/nivel-rutas.test.ts`
- Create: `app/componentes/pantalla-nivel.tsx`, `app/componentes/boton-subir-nivel.tsx`
- Modify: `app/repertorio/page.tsx`, `app/misas/page.tsx`, `app/historial/page.tsx`,
  `app/sugerencias/page.tsx`, `app/herramientas/page.tsx`,
  `app/coro/miembros/page.tsx`, `app/repertorio/archivados/page.tsx`

**Interfaces:**
- Produces:
  - `type Superficie = 'catalogo' | 'misasLista' | 'historial' | 'sugerencias' | 'herramientas' | 'miembros' | 'archivados' | 'favoritas' | 'miPerfil' | 'misasDetalle' | 'lectura'`
  - `nivelMinimo(superficie: Superficie, rolLocal: 'miembro' | 'director'): Nivel`
  - `nivelPermite(nivel: Nivel, superficie: Superficie, rolLocal: 'miembro' | 'director'): boolean`
  - `PantallaNivel({ sesion, minimo, volverHref, volverTexto })`
  - `BotonSubirNivel({ nivel }: { nivel: Nivel })`

- [ ] **Step 1: Write the failing map test**

```ts
import { describe, expect, test } from 'vitest'
import { nivelMinimo, nivelPermite } from './nivel-rutas'

describe('nivel-rutas', () => {
  test('las superficies del director y del miembro tienen sus mínimos', () => {
    expect(nivelMinimo('historial', 'miembro')).toBe('alta')
    expect(nivelMinimo('historial', 'director')).toBe('alta')
    expect(nivelMinimo('misasLista', 'director')).toBe('facil')
    expect(nivelMinimo('misasLista', 'miembro')).toBe('media')
    expect(nivelMinimo('miembros', 'director')).toBe('media')
    expect(nivelMinimo('catalogo', 'miembro')).toBe('media')
    expect(nivelMinimo('favoritas', 'miembro')).toBe('facil')
  })

  test('un nivel menor no abre la superficie; el mínimo y los mayores sí', () => {
    expect(nivelPermite('facil', 'historial', 'miembro')).toBe(false)
    expect(nivelPermite('alta', 'historial', 'miembro')).toBe(true)
    expect(nivelPermite('facil', 'misasLista', 'director')).toBe(true)
    expect(nivelPermite('facil', 'catalogo', 'director')).toBe(false)
    expect(nivelPermite('media', 'catalogo', 'director')).toBe(true)
    expect(nivelPermite('media', 'miembros', 'director')).toBe(true)
  })
})
```

Run: `npx vitest run lib/motores/nivel-rutas.test.ts`
Expected: FAIL; módulo inexistente.

- [ ] **Step 2: Implement `nivel-rutas.ts`**

Use a record:

```ts
const MINIMOS: Record<Superficie, Record<'miembro' | 'director', Nivel>> = {
  catalogo: { miembro: 'media', director: 'media' },
  misasLista: { miembro: 'media', director: 'facil' },
  historial: { miembro: 'alta', director: 'alta' },
  sugerencias: { miembro: 'alta', director: 'alta' },
  herramientas: { miembro: 'alta', director: 'alta' },
  miembros: { miembro: 'alta', director: 'media' },
  archivados: { miembro: 'alta', director: 'alta' },
  favoritas: { miembro: 'facil', director: 'facil' },
  miPerfil: { miembro: 'facil', director: 'facil' },
  misasDetalle: { miembro: 'facil', director: 'facil' },
  lectura: { miembro: 'facil', director: 'facil' },
}

const ORDEN: Nivel[] = ['facil', 'media', 'alta']
export function nivelMinimo(s: Superficie, rolLocal: 'miembro' | 'director'): Nivel {
  return MINIMOS[s][rolLocal]
}
export function nivelPermite(n: Nivel, s: Superficie, rolLocal: 'miembro' | 'director'): boolean {
  return ORDEN.indexOf(n) >= ORDEN.indexOf(nivelMinimo(s, rolLocal))
}
```

Run the test. Expected: PASS.

- [ ] **Step 3: Create `PantallaNivel` and `BotonSubirNivel`**

`PantallaNivel` server component:

```tsx
export default function PantallaNivel({ sesion, minimo, volverHref, volverTexto }: {
  sesion: SesionCantoral
  minimo: Nivel
  volverHref: string
  volverTexto: string
}) {
  const nombre = { facil: 'Fácil', media: 'Media', alta: 'Alta' }[minimo]
  const actual = { facil: 'Fácil', media: 'Media', alta: 'Alta' }[sesion.nivel]
  return (
    <><Cabecera sesion={sesion} /><main className="...">
      <h1 className="titulo-pantalla leading-tight">Esto es parte del nivel {nombre}</h1>
      <p className="mt-2 max-w-prose text-sm text-texto-tenue">
        Tu nivel es {actual}. Para ver esta pantalla, subí a {nombre}.
      </p>
      <BotonSubirNivel nivel={minimo} />
      <Link href={volverHref} className="...">{volverTexto}</Link>
    </main></>
  )
}
```

`BotonSubirNivel` client: `guardarNivel({ nivel })` + `router.refresh`, with the
`tactil` class and a `role="status"` error.

- [ ] **Step 4: Add the gate to each surface**

In each page, after `obtenerSesion`/aprobación y después del bloque de «sin
coro», before the page's own permission check:

```ts
const rolLocal = sesion.sujeto.rolLocal === 'director' ? 'director' : 'miembro'
const superficie = 'historial' as const // el de cada página
if (!nivelPermite(sesion.nivel, superficie, rolLocal)) {
  return (
    <PantallaNivel
      sesion={sesion}
      minimo={nivelMinimo(superficie, rolLocal)}
      volverHref="/"
      volverTexto={rolLocal === 'miembro' ? 'Volver a Mi misa' : 'Volver a Hoy'}
    />
  )
}
```

Aplica a:

- `app/repertorio/page.tsx` → `catalogo`.
- `app/misas/page.tsx` → `misasLista`.
- `app/historial/page.tsx` → `historial`.
- `app/sugerencias/page.tsx` → `sugerencias`.
- `app/herramientas/page.tsx` → `herramientas`.
- `app/coro/miembros/page.tsx` → `miembros`.
- `app/repertorio/archivados/page.tsx` → `archivados`.

No se gatean `favoritas`, `mi-perfil`, `misas/[id]`, `misas/[id]/[filaId]` ni
`repertorio/[cantoId]`.

- [ ] **Step 5: Verify with Playwright**

- Miembro Fácil: `/historial` muestra «Esto es parte del nivel Alta»; «Subir a
  Alta» desbloquea y `/historial` carga.
- Miembro Media: `/herramientas` muestra el portón de Alta.
- Director Fácil: `/repertorio` muestra el portón de Media; `/misas` entra
  normal.
- Director Media: `/historial` muestra el portón de Alta.
- Admin con coro: como director; en Fácil, `/repertorio` con portón.
- Admin sin coro: no ve portones de nivel; sus pantallas de instalación no
  pasan por el gate.

- [ ] **Step 6: Run the suite and commit**

```bash
npm test && npx tsc --noEmit && npm run lint
git add lib/motores/nivel-rutas.ts lib/motores/nivel-rutas.test.ts app/componentes/pantalla-nivel.tsx app/componentes/boton-subir-nivel.tsx app/repertorio/page.tsx app/misas/page.tsx app/historial/page.tsx app/sugerencias/page.tsx app/herramientas/page.tsx app/coro/miembros/page.tsx app/repertorio/archivados/page.tsx
git commit -m "feat: portón de nivel en superficies avanzadas"
```

---

### Task 9: Primer ingreso, limpieza y verificación completa

**Files:**
- Modify: `app/componentes/tarjeta-tarea.tsx` (si quedó algún `guardarModo`)
- Delete: `app/mas/boton-nivel.tsx` (ya no se usa)
- Modify: `docs/DESIGN.md` (prosa del modo simple y la navegación)
- Test: Playwright end-to-end, suite completa, build

**Interfaces:**
- Consumes: todo lo anterior.
- No produce firmas nuevas.

- [ ] **Step 1: Finish the first-run card**

`TarjetaTarea` must:

- Show when `nivelGuardado === null`.
- **Cantar** → `guardarTarea({ tarea: 'leer' })` (guarda `modo='facil'` y
  `mostrar_acordes=false`).
- **Cantar + instrumento** → `guardarTarea({ tarea: 'tocar' })`.
- **Ver la app completa** → `guardarNivel({ nivel: 'alta' })`.
- No quede ninguna llamada a `guardarModo`.

- [ ] **Step 2: Remove the last old toggle**

Delete `app/mas/boton-nivel.tsx`; verify `grep -rn "guardarModo\|BotonModo\|BotonNivel\|modoGuardado\|sesion.modo" app lib` returns nothing.
Barre además los comentarios históricos `modo simple`/`modo normal` con
`grep -rn "modo simple\|modo normal" app lib` en `app/mas/opciones.tsx`,
`app/componentes/selector-tema.tsx`, `app/componentes/tema.ts`,
`app/misas/[id]/inscripcion.tsx`, `app/repertorio/[cantoId]/acciones.ts`,
`lib/datos/inscripciones.ts`, `lib/motores/agenda.ts` y su test: son comentarios,
no comportamiento.
Cierra además los dos Minor de Task 3: en `app/page.tsx`, cambia el `metadata`
estático por `generateMetadata` que devuelve «Mi misa · Cantoral» cuando
`sesion.sujeto.rolLocal === 'miembro'` y «Hoy · Cantoral» en el resto; mueve el
comentario «A dónde va este usuario al entrar…» para que quede sobre
`rutaInicial`. En la spec, aclara que `/coros` es la portada del usuario sin
coro y que el `sin_coro` del portón queda como respaldo de un rol aprobado que
no es `usuario`.
Cierra los Minor de Task 5: quita el enlace extra «Volver a Mi misa» de
`/buscar`; lee `q` tolerando `string | string[]` en `/buscar` y `favoritas`;
deriva `buscarEnMas` de si la pestaña `Buscar` se agregó; y deja `Mi misa`
activo en `/misas` y `/misas/[id]` para el miembro Fácil (extiende
`DestinoNav` o usa el `tambien` de «Más», lo que sea menor).
Cierra también el Minor 1 de Task 6: usa `conCuentas` en las ramas planas de
Fácil/Media, no `esAdmin` directo, para que Alta y Fácil/Media tengan una sola
fuente.
Cierra los Minor de Task 7: en Fácil, los acordes no deben quedar como botones
sin efecto cuando no hay `HojaDiagramas` (renderizarlos como texto); extrae el
objeto `herramientasLectura` repetido en las dos lecturas; y no consultes
historial, versiones ni sugerencias del canto en Media, que solo Alta usa.
Cierra la nota de Task 8: en `miembros`, el permiso `administrar_miembros` va
antes del portón, para que un miembro sin permiso no vea «Subir»; en
`sugerencias` y `archivados` el portón después del bloque fundido de «sin coro
/ sin permiso» es aceptable.
Cierra el resto de los Minor de Task 8: «sube a {nivel}» en tuteo (no «subí»);
actualiza el comentario de `PantallaNivel`; mueve el `router.refresh` de
`BotonSubirNivel` bajo el `ok`; exporta los nombres y el orden de los niveles
desde `nivel.ts` en vez de repetirlos; agrega los tests de las cuatro
superficies que faltan en `nivel-rutas.test.ts`; y para un usuario sin coro que
abra el portón por URL, usa «Volver a Tus coros» (o no muestres el portón).
Update `docs/DESIGN.md` where it describes «modo simple»: the three levels, the
role floor, and the reading depth.

- [ ] **Step 3: Run the full static suite**

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

Expected: 0 failures, 0 type errors, 0 lint errors, build clean.

- [ ] **Step 4: Run the Playwright matrix at 360 px**

Usa Playwright headless (Chromium 1243) con las cuentas de la semilla:

- Miembro sin elección: primera entrada muestra la tarjeta; Cantar → Fácil con
  letra sin acordes; Cantar + instrumento → Fácil con acordes y tono; Ver la app
  completa → Alta.
- Miembro Fácil: barra `Mi misa · Buscar · Más`; sin misa ofrece Buscar y
  Favoritas; `/historial` portón Alta; subir y volver.
- Miembro Media: `Mi misa · Canciones · Misas · Más`; sin Historial ni
  Herramientas.
- Miembro Alta: Historial, Sugerencias, Herramientas, Favoritas.
- Director: Alta por defecto; bajar a Fácil conserva Hoy/Misas/armado; baja a
  Fácil y ve `Cuentas y coros` si es admin.
- Admin que dirige: barra del coro, Hoy, selector de nivel; `Cuentas y coros` en
  Más en todos los niveles.
- Admin sin coro: Cuentas y coros, sin selector.
- Lectura: Fácil con instrumento muestra acordes; Fácil sin instrumento no;
  Media muestra diagramas y Ensayar; Alta muestra editar/historial/versiones.
- 0 scroll horizontal, 0 errores de consola en todas las pantallas.

- [ ] **Step 5: Verify the migration against a fresh local state**

Si el seed no tiene filas con `simple`/`normal`, inserta una preferencia de
prueba en un perfil de prueba, aplica la migración en una base scratch o usa el
perfil del seed y comprueba el mapeo; luego restaura el valor. La verificación
mínima: el check acepta `facil/media/alta` y rechaza `simple/normal`.

- [ ] **Step 6: Update the deployment note**

En `docs/superpowers/specs/2026-12-03-niveles-complejidad-design.md` (o el
README de deploy) deja escrito: aplicar
`supabase/migrations/20261203000000_niveles.sql` **antes** del deploy, y
reaplicar el ExtraHosts después. No hay tablas nuevas.

- [ ] **Step 7: Commit**

```bash
git add -A app lib docs
git commit -m "feat: niveles facil media alta completos"
```

---

## Self-Review

- **Cobertura del spec:** migración y motor (Task 1), sesión/preferencias (Task 2),
  portada por rol (Task 3), selector y preferencias (Task 4), barra/Buscar/retorno
  (Task 5), Más (Task 6), lectura (Task 7), portón (Task 8), primer ingreso y
  verificación (Task 9).
- **Admin que dirige:** `nivelEfectivo` (Task 1), portada (Task 3), barra (Task 5),
  Más (Task 6), portón (Task 8) y verificación (Task 9).
- **Sin callejones:** Buscar en Fácil (Task 5), portón con subida (Task 8), retorno
  a Mi misa (Task 7).
- **Migración:** Task 1 con mapeo y verificación; Task 9 con la nota de deploy.
- **Tipos:** `Nivel`, `NivelGuardado`, `nivelEfectivo`, `nivelMinimo`,
  `nivelPermite`, `volverDeLectura(desde, nivel, rolLocal)`, `guardarNivel`, `SelectorNivel`,
  `PantallaNivel`, `BotonSubirNivel`; los nombres se mantienen entre tareas.
