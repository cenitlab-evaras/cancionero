# Escenario en la app — Fase 1 (sistema visual, shell del miembro, Mi misa, Buscar, Perfil) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bajar la dirección A · Escenario a la app Next.js real para el miembro: tokens y tipografía nuevos, barra de 3 pestañas (Mi misa · Buscar · Perfil), Mi misa con acción única, Buscar con filtros y orden litúrgico, y Perfil con secciones; sin tocar RLS ni motores de cifrado.

**Architecture:** Server Components leen datos con `lib/datos/*` y deciden con motores puros nuevos en `lib/motores/` (`tema`, `navegacion`, `portada-misa`, `momentos`). Los componentes de cliente existentes (`Inscripcion`, `TamanoLetra`, `BotonFavorito`, `BotonSalir`) se reutilizan. La lectura/tocar (Fase 2) solo recibe el restyle de tokens en esta fase.

**Tech Stack:** Next.js 16 (App Router) · React 19 · Tailwind 4 · Supabase · zod · vitest · Playwright (verificación manual/script).

**Spec:** `docs/superpowers/specs/2026-12-16-escenario-app-design.md`

## Global Constraints

- Todo el código, comentarios y UI en español de Chile, tutear; los identificadores también en español (`app/`, `lib/`).
- RLS activa y sin cambios; no crear tablas ni migraciones. Se usan `preferencias_perfil.mostrar_acordes`, `tamano_letra`, `mostrar_lecturas`, cookie `cantoral_tema` e `inscripciones` existentes.
- Motores puros en `lib/motores/` (sin Supabase, sin red, sin reloj), cada uno con su `.test.ts` al lado. Tests con vitest: `npm test` (corre `lib/**/*.test.ts`).
- No tocar los motores de cifrado ni JetBrains Mono 0.6em.
- Tokens Escenario (oscuro): fondo `#0b0a08`, superficie `#15120e`, superficie-alta `#1c1813`, borde `#2b241c`, borde-fuerte `#85745f`, texto `#f5efe5`, texto-tenue `#a89c8b`, acorde y acento `#ffae33`, sobre-acento `#17110a`, peligro `#e5674f`. Los temas `claro` y `alto` conservan sus valores.
- Tipografía: Archivo (display/títulos), Atkinson Hyperlegible Next (interfaz/cuerpo), JetBrains Mono (cifrado). Escala fija en rem; ningún texto <12px; cuerpo ≥14px; objetivos táctiles ≥44×44; foco visible global de 2px con `--color-acento`.
- Rutas y permisos existentes se conservan; toda pantalla vuelve a llamar `obtenerSesion()` y respeta `aprobado` y `puede()`.
- Verificación de UI corriendo la app a 360 px (sin scroll horizontal, sin errores de consola). No abrir el navegador del usuario sin permiso; Playwright headless sí.

## Review Focus

- **Miembro sin misa próxima**: `/` muestra «Mi misa» con vacío legible («No hay misas por delante…») y filas «Buscar un canto» y «Tus favoritas»; no debe romper con `misa = null`. (Task 3)
- **Miembro en cualquier nivel (Fácil/Media/Alta)**: ve las mismas 3 pestañas y ninguna etiqueta de nivel/rol; la barra no cambia según `sesion.nivel`. (Task 2)
- **Buscar con `q` vacío o sin coincidencias, y con `q` + `Guardadas`**: el vacío habla de la búsqueda si hay `q`, y de guardar si no hay `q`; `?filtro=` desconocido cae en `todas`. (Task 4)
- **Director y admin no pierden accesos**: director ve Hoy · Misas · Perfil y sigue entrando a `/misas`, `/repertorio`, `/coro`, `/herramientas`; admin sin coro conserva Cuentas y coros · Más. (Task 2 / Task 5)
- **Legibilidad y 360 px**: en `Mi misa` el título de 42px y la fila Voy no desbordan; en `Perfil` y `Buscar` nada <12px; contraste de `borde-fuerte` ≥3:1 en controles; nothing se rompe con tema claro/alto. (Task 6)

---

### Task 1: Tema puro, tokens Escenario y tipografía Archivo

**Files:**
- Create: `lib/motores/tema.ts`, `lib/motores/tema.test.ts`
- Modify: `app/componentes/tema.ts`, `app/globals.css`, `app/layout.tsx`, `docs/DESIGN.md`
- Test: `lib/motores/tema.test.ts`

**Interfaces:**
- Produces (`@/lib/motores/tema`): `COOKIE_TEMA = 'cantoral_tema'`, `TEMAS = ['oscuro','claro','alto'] as const`, `type Tema`, `NOMBRES_TEMA: Record<Tema, string>`, `COLOR_BARRA: Record<Tema, string>`, `esTema(valor: unknown): valor is Tema`, `siguienteTema(actual: Tema): Tema`.
- `app/componentes/tema.ts` queda como `export * from '@/lib/motores/tema'` para no tocar a sus importadores.

- [ ] **Step 1: Escribir el test que falla** — `lib/motores/tema.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { COLOR_BARRA, NOMBRES_TEMA, esTema, siguienteTema } from './tema'

describe('tema', () => {
  test('la rueda es Noche → Papel → Alto → Noche', () => {
    expect(siguienteTema('oscuro')).toBe('claro')
    expect(siguienteTema('claro')).toBe('alto')
    expect(siguienteTema('alto')).toBe('oscuro')
  })
  test('esTema rechaza valores desconocidos', () => {
    expect(esTema('oscuro')).toBe(true)
    expect(esTema('gris')).toBe(false)
    expect(esTema(null)).toBe(false)
  })
  test('nombres visibles y color de barra Escenario', () => {
    expect(NOMBRES_TEMA).toEqual({ oscuro: 'Oscuro cálido', claro: 'Claro papel', alto: 'Alto contraste' })
    expect(COLOR_BARRA.oscuro).toBe('#0b0a08')
  })
})
```

- [ ] **Step 2: Correr el test y verlo fallar** — `npx vitest run lib/motores/tema.test.ts` → FAIL: no resuelve `./tema`.
- [ ] **Step 3: Crear `lib/motores/tema.ts`** con las constantes y funciones de la interfaz (misma lógica actual de `siguienteTema`/`esTema`, más `NOMBRES_TEMA` y `COLOR_BARRA = { oscuro: '#0b0a08', claro: '#faf6ee', alto: '#000000' }`). En `app/componentes/tema.ts` reemplazar el contenido por `export * from '@/lib/motores/tema'`.
- [ ] **Step 4: Correr el test** — `npx vitest run lib/motores/tema.test.ts` → PASS.
- [ ] **Step 5: Tokens en `app/globals.css`** — en `@theme` del bloque oscuro (`:root`), reemplazar por los valores de la tabla de Global Constraints los tokens `--color-fondo`, `--color-superficie`, `--color-superficie-alta`, `--color-borde`, `--color-borde-fuerte`, `--color-texto`, `--color-texto-tenue`, `--color-acorde`, `--color-acento`, `--color-sobre-acento`, `--color-peligro`, `--color-sobre-peligro`, `--color-exito`. No tocar `:root[data-tema="claro"]` ni `:root[data-tema="alto"]`.
- [ ] **Step 6: Tipografía Archivo** — en `app/layout.tsx` cambiar el import a `Archivo` (next/font/google, `variable: "--fuente-display"`, `subsets: ["latin"]`, `weight: ["400","500","600","700","800"]`, `display: "swap"`) y quitar `Source_Serif_4`; agregar `${archivo.variable}` al `className` del `<html>`. En `globals.css`: `--font-titulo: var(--fuente-display), system-ui, sans-serif;`; `.titulo-pantalla { font-weight: 800; letter-spacing: -0.03em; font-size: 1.875rem; }`; `.titulo-libro { font-weight: 700; }`; agregar `.titulo-misa { font-family: var(--font-titulo); font-size: 2.625rem; line-height: 1; font-weight: 800; letter-spacing: -0.035em; }`. Documentar tokens, tipografía y la excepción de etiquetas de 12px en `docs/DESIGN.md`.
- [ ] **Step 7: Verificar** — `npm test && npm run build` → todo verde.
- [ ] **Step 8: Commit** — `git add lib/motores/tema.ts lib/motores/tema.test.ts app/componentes/tema.ts app/globals.css app/layout.tsx docs/DESIGN.md && git commit -m "feat(escenario): tokens oscuros, tema puro y tipografía Archivo"`.

---

### Task 2: Navegación del miembro (3 pestañas)

**Files:**
- Create: `lib/motores/navegacion.ts`, `lib/motores/navegacion.test.ts`
- Modify: `app/componentes/barra-nav.tsx`, `app/componentes/destinos-nav.tsx`
- Test: `lib/motores/navegacion.test.ts`

**Interfaces:**
- Consumes: `puede` y `type Sujeto` de `@/lib/permisos`.
- Produces: `export type DestinoNavId = 'mi-misa' | 'hoy' | 'buscar' | 'misas' | 'perfil' | 'mas' | 'cuentas'`; `export function destinosDeNav(sujeto: Sujeto, conCoro: boolean): DestinoNavId[]`.

- [ ] **Step 1: Test que falla** — `lib/motores/navegacion.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { destinosDeNav } from './navegacion'

const miembro = { rol: 'usuario' as const, aprobado: true, rolLocal: 'miembro' as const }
const director = { rol: 'usuario' as const, aprobado: true, rolLocal: 'director' as const }
const admin = { rol: 'admin' as const, aprobado: true, rolLocal: null }

describe('destinosDeNav', () => {
  test('miembro con coro: Mi misa · Buscar · Perfil', () => {
    expect(destinosDeNav(miembro, true)).toEqual(['mi-misa', 'buscar', 'perfil'])
  })
  test('director con coro: Hoy · Misas · Perfil', () => {
    expect(destinosDeNav(director, true)).toEqual(['hoy', 'misas', 'perfil'])
  })
  test('admin sin coro conserva Cuentas y coros · Más', () => {
    expect(destinosDeNav(admin, false)).toEqual(['cuentas', 'mas'])
  })
  test('sin coro o sin aprobar cae en Más', () => {
    expect(destinosDeNav(miembro, false)).toEqual(['mas'])
    expect(destinosDeNav({ ...miembro, aprobado: false }, true)).toEqual(['mas'])
  })
})
```

- [ ] **Step 2: Correr y verlo fallar** — `npx vitest run lib/motores/navegacion.test.ts` → FAIL: módulo inexistente.
- [ ] **Step 3: Implementar `lib/motores/navegacion.ts`** con las reglas del spec §4 (admin sin coro → `['cuentas','mas']`; con coro y `puede(sujeto,'ver_repertorio')` → miembro `['mi-misa','buscar','perfil']` o director `['hoy','misas','perfil']`; resto `['mas']`).
- [ ] **Step 4: Test en verde** — `npx vitest run lib/motores/navegacion.test.ts` → PASS.
- [ ] **Step 5: `barra-nav.tsx`** — usar `destinosDeNav(sesion.sujeto, !!sesion.coroActivo)` y un mapa `Record<DestinoNavId, DestinoNav>` con: `mi-misa` `{href:'/', texto:'Mi misa', icono:<IconoInicio/>, exacto:true, tambien:['/misas']}`, `hoy` `{href:'/', texto:'Hoy', icono:<IconoInicio/>, exacto:true}`, `buscar` `{href:'/buscar', texto:'Buscar', icono:<IconoBuscar/>}`, `misas` `{href:'/misas', texto:'Misas', icono:<IconoMisas/>}`, `perfil` `{href:'/mi-perfil', texto:'Perfil', icono:<IconoPerfil/>, tambien:['/mi-perfil/ficha','/historial','/sugerencias']}`, `cuentas` `{href:'/admin/perfiles', texto:'Cuentas y coros', icono:<IconoAdmin/>}`, `mas` `{href:'/mas', texto:'Más', icono:<IconoMas/>, tambien:['/buscar','/favoritas','/mi-perfil','/coros','/historial','/sugerencias','/coro','/admin','/herramientas']}`. Quitar toda la lógica de `esFacil`/`esMiembro` de la barra.
- [ ] **Step 6: Estilo de `destinos-nav.tsx`** — el activo es una pastilla `rounded-xl bg-superficie text-acento font-bold` con `aria-current="page"` (y sin la barra de 3px superior); el inactivo `text-texto-tenue`; cada link `min-h-11` dentro de un `<ul>` de `h-[4.5rem] px-2 pt-1.5`; texto `text-xs font-semibold`. Mantener `className="barra-nav …"` y `pb-[env(safe-area-inset-bottom)]`.
- [ ] **Step 7: Verificar** — `npm test && npm run build`; no quedan imports sin usar (`npm run lint`).
- [ ] **Step 8: Commit** — `git add lib/motores/navegacion.ts lib/motores/navegacion.test.ts app/componentes/barra-nav.tsx app/componentes/destinos-nav.tsx && git commit -m "feat(escenario): barra del miembro de 3 pestañas"`.

---

### Task 3: Cabecera Escenario y Mi misa

**Files:**
- Create: `app/componentes/cabecera-escenario.tsx`, `lib/motores/portada-misa.ts`, `lib/motores/portada-misa.test.ts`
- Modify: `app/mi-misa.tsx`
- Test: `lib/motores/portada-misa.test.ts`

**Interfaces:**
- Consumes: `SesionCantoral` de `@/lib/sesion`; `EscudoCoro` de `@/app/componentes/escudo-coro`; `Inscripcion` de `@/app/misas/[id]/inscripcion`; `tonalidadDeLaFila` de `@/lib/motores/tono-en-la-misa`; datos de `@/lib/datos/misas` (`obtenerMisa`, `CantoDeMisa`, `MisaCompleta`), `elegirMisaDeMiembro` de `@/lib/motores/agenda`, `cuandoFalta`/`fechaLarga` de `@/lib/motores/fecha`, `misasDelCoro`, `misasDondeVoy`, `inscritosDeMisa`, `lecturasDeMisa`, `preferenciasDelPerfil`, `sePuedeInscribir`, `hoyISO`, `tamanoDeLectura`.
- Produces:
  - `app/componentes/cabecera-escenario.tsx`: `export default function CabeceraEscenario({ sesion }: { sesion: SesionCantoral })` — escudo (`EscudoCoro` con el coro activo, tamano 36) + nombre corto del coro (`sesion.coroActivo?.nombre`) + `<Link href="/mi-perfil" aria-label="Tu perfil">` con inicial (`sesion.nombre?.[0] ?? sesion.email[0]`, mayúscula) en círculo 36px.
  - `lib/motores/portada-misa.ts`: `export type AccionDeMisa = { tipo: 'empezar'; href: string; etiqueta: string } | { tipo: 'vacia' }`; `export function accionPrincipal(misa: { id: string; cantos: { id: string; titulo: string; momentoNombre: string }[] }): AccionDeMisa`.

- [ ] **Step 1: Test que falla** — `lib/motores/portada-misa.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { accionPrincipal } from './portada-misa'

describe('acción principal de Mi misa', () => {
  test('con cantos: Empezar al primer canto con momento · título', () => {
    expect(
      accionPrincipal({
        id: 'm1',
        cantos: [
          { id: 'f1', titulo: 'Abre tu jardín', momentoNombre: 'Entrada' },
          { id: 'f2', titulo: 'Hoy perdóname', momentoNombre: 'Perdón' },
        ],
      })
    ).toEqual({ tipo: 'empezar', href: '/misas/m1/f1', etiqueta: 'Entrada · Abre tu jardín' })
  })
  test('sin cantos: misa vacía', () => {
    expect(accionPrincipal({ id: 'm1', cantos: [] })).toEqual({ tipo: 'vacia' })
  })
})
```

- [ ] **Step 2: Correr y verlo fallar** — `npx vitest run lib/motores/portada-misa.test.ts` → FAIL.
- [ ] **Step 3: Implementar `lib/motores/portada-misa.ts`**; correr el test → PASS.
- [ ] **Step 4: Crear `cabecera-escenario.tsx`** con las clases: `header` `flex items-center justify-between px-5 pt-5 pb-1`; nombre `text-[13px] font-semibold tracking-wide`; inicial en `grid size-9 place-items-center rounded-full border border-borde bg-superficie text-[13px] font-bold`.
- [ ] **Step 5: Reescribir la vista de `app/mi-misa.tsx`** (mantener `generateMetadata`, `obtenerSesion`, la elección de misa, inscripción, lecturas y permisos; solo cambia el JSX):
  - Cabecera: `<CabeceraEscenario sesion={sesion} />`.
  - `<main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-3 pb-10">`; eyebrow `text-[11px] font-bold tracking-[0.18em] text-acento uppercase` con `fechaLarga(misa.fecha)` (o «Sin fecha»); `h1` con `className="titulo-misa mt-1"`; meta `text-[13px] text-texto-tenue` con `{cuando} · {cantos}`.
  - `<Inscripcion misaId={misa.id} mia={miInscripcion} editable={abierta} simple />` (reutilizado tal cual; sus botones ya son `tactil` ≥44px) inmediatamente después de la meta.
  - Si `accionPrincipal(misa)` es `empezar`: `<Link href={href} className="mt-3.5 flex min-h-[72px] w-full items-center gap-4 rounded-2xl bg-acento px-5 py-4 text-sobre-acento">` con `IconoReproducir` en círculo `bg-black/15`, «Empezar» `text-[24px] font-extrabold tracking-[-0.02em]`, `etiqueta` `text-[13px] font-semibold opacity-80`, `IconoSeguir` a la derecha. Si es `vacia`: `<p className="mt-4 text-sm text-texto-tenue">Esta misa todavía no tiene cantos.</p>`.
  - `h2` etiqueta «Los cantos» (`text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase`) y `<ol>`: cada canto `<Link href={`/misas/${misa.id}/${c.id}`} className="flex w-full items-center gap-3 border-b border-borde py-3 text-left last:border-0">` con número `w-4 font-mono text-[14px] font-bold text-texto-tenue`, bloque momento (`text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase`) + título (`text-[18px] leading-tight font-bold`), y a la derecha `<span className="font-mono text-[14px] font-semibold text-acorde">{tonalidadDeLaFila(c.tonalidadOriginal, c.tonoDeMisa) ?? '—'}</span>`.
  - Fila `<Link href={`/misas/${misa.id}`} className="mt-3 flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-borde-fuerte px-3.5 py-3">` con `IconoLista`, «Lecturas de la misa», `lecturas.length` y `IconoSeguir`.
  - Bloque sin misa: `h1.titulo-misa` «Mi misa»; `<p className="mt-2 text-[15px] text-texto-tenue">No hay misas por delante.</p>` + `Cuando el director agende la próxima, aparece acá.`; filas `<Link href="/buscar">` «Buscar un canto» (`IconoBuscar`) y `<Link href="/favoritas">` «Tus favoritas» (`IconoFavorito`), con el estilo de fila con `border-borde-fuerte`.
  - No renderizar `Cabecera` vieja ni `TarjetaTarea` en esta vista.
- [ ] **Step 6: Verificar** — `npm test && npm run build`; correr la app (`npm run dev -- -p 3001`, Supabase local) y mirar `/` como `musico@cantoral.local` a 360 px con Playwright headless: sin scroll horizontal, sin errores de consola, botón Empezar presente y navegando a `/misas/...`.
- [ ] **Step 7: Commit** — `git add app/componentes/cabecera-escenario.tsx lib/motores/portada-misa.ts lib/motores/portada-misa.test.ts app/mi-misa.tsx && git commit -m "feat(escenario): Mi misa con acción única y cabecera del miembro"`.

---

### Task 4: Buscar Escenario con filtros y orden litúrgico

**Files:**
- Create: `lib/motores/momentos.ts`, `lib/motores/momentos.test.ts`
- Modify: `app/buscar/page.tsx`
- Test: `lib/motores/momentos.test.ts`

**Interfaces:**
- Consumes: `repertorioPorMomento(coroId)` (`GrupoDeMomento { codigo, nombre, orden, cantos: CantoDeLista[] }`), `favoritosDelCoro(coroId)`, `buscarCantos(coroId, q, 20)` de `@/lib/datos/repertorio`; `BotonFavorito` de `@/app/favoritas/boton-favorito`; `CabeceraEscenario`; `IconoBuscar`, `IconoFavorito`; `Seguir` etc.
- Produces: `lib/motores/momentos.ts`: `export function gruposEnOrdenLiturgico<T extends { orden: number; cantos: unknown[] }>(grupos: T[]): T[]` — ordena por `orden` ascendente (estable ante empates) y filtra grupos con `cantos.length > 0`; no muta la entrada.

- [ ] **Step 1: Test que falla** — `lib/motores/momentos.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { gruposEnOrdenLiturgico } from './momentos'

describe('gruposEnOrdenLiturgico', () => {
  test('ordena por orden litúrgico y descarta grupos vacíos', () => {
    const entrada = [
      { codigo: 'comunion', orden: 6, cantos: [{ id: 'a' }] },
      { codigo: 'vacio', orden: 2, cantos: [] },
      { codigo: 'entrada', orden: 1, cantos: [{ id: 'b' }] },
      { codigo: 'santo', orden: 5, cantos: [{ id: 'c' }] },
    ]
    expect(gruposEnOrdenLiturgico(entrada).map((g) => g.codigo)).toEqual(['entrada', 'santo', 'comunion'])
    expect(entrada.map((g) => g.codigo)).toEqual(['comunion', 'vacio', 'entrada', 'santo'])
  })
})
```

- [ ] **Step 2: Correr y verlo fallar** — `npx vitest run lib/motores/momentos.test.ts` → FAIL.
- [ ] **Step 3: Implementar `lib/motores/momentos.ts`**; test en verde.
- [ ] **Step 4: Reescribir `app/buscar/page.tsx`** (server component):
  - Firma: `searchParams: Promise<{ q?: string | string[]; filtro?: string | string[] }>`. Leer primer valor de `q` (trim) y de `filtro`; `tipoFiltro: 'todas'|'guardadas'|'momento'` = `filtro === 'guardadas' || filtro === 'momento' ? filtro : 'todas'`.
  - Mantener `obtenerSesion`, redirects y el caso sin coro. 
  - Datos: `const [ancladas, todos] = await Promise.all([favoritosDelCoro(coro.id), repertorioPorMomento(coro.id)])`; `const grupos = gruposEnOrdenLiturgico(todos)`; `const ancladasIds = new Set(ancladas.map(f => f.id))`; si `q`, `const resultados = await buscarCantos(coro.id, q, 20)`.
  - Vista: `<CabeceraEscenario sesion={sesion} />`, `<h1 className="titulo-pantalla leading-none">Buscar</h1>`, formulario `<form action="/buscar" role="search">` con `<input type="search" name="q" defaultValue={q} placeholder="Canto o momento" aria-label="Buscar canto o momento" className="h-12 w-full rounded-2xl border border-borde-fuerte bg-superficie pr-3 pl-10 text-[15px] font-medium outline-none placeholder:text-texto-tenue" />` (icono lupa `IconoBuscar` posicionado), botón submit `className="sr-only"` «Buscar».
  - Segmentado de 3 `<Link>` (`href` `/buscar?filtro=…` conservando `&q=` si hay `q`) con `aria-current={activo ? 'page' : undefined}`, cada uno `h-11 rounded-full text-[12.5px] font-bold`; activo `bg-acento text-sobre-acento`, inactivo `text-texto-tenue font-semibold`; contenedor `grid grid-cols-3 rounded-full border border-borde-fuerte bg-superficie p-1`.
  - Lista resultante: construir `filas` como `{canto: CantoDeLista}[]` con `momento`:
    - Si `q`: base `resultados.map(r => ({ id: r.id, titulo: r.titulo, autor: r.autor, momentoNombre }))` usando un mapa id→momento de `grupos` (si el resultado no está en los grupos, momento vacío); si `tipoFiltro === 'guardadas'` filtrar por `ancladasIds`; si `'momento'`, ordenar por `momentoOrden` y mostrar subencabezados por momento; si `'todas'`, lista plana.
    - Si no `q`: si `'todas'` → todos los grupos con subencabezado por momento (`h3` `text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase mt-2`); si `'guardadas'` → aplanar grupos y filtrar por `ancladasIds`; si `'momento'` → los grupos con subencabezados.
  - Encabezado de lista: `h2` `text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase` con «Todos los cantos» / «Guardadas» / «Por momento» y contador `{n} cantos` (o `1 canto`).
  - Fila de canto: `<Link href={`/repertorio/${id}?desde=buscar${q ? `&q=${encodeURIComponent(q)}` : ''}`} className="flex w-full items-center gap-3 py-2.5 text-left">` con momento 12px tenue, título `text-[16.5px] leading-tight font-bold`, tono `font-mono text-[13.5px] font-semibold text-acorde` (usa `tonalidadOriginal ?? '—'`), y `BotonFavorito cantoId={id} anclado={ancladasIds.has(id)}`. Cuando se muestran subencabezados de momento, el momento por fila se omite.
  - Vacío: `<div className="mt-6 flex flex-col items-center border-y border-borde px-5 py-7 text-center">` con icono `IconoBuscar`, título y cuerpo según el spec §4 (si `q`: «Sin resultados para «q»» + consejo de título/momento; si no `q` y `guardadas`: «Todavía no guardaste cantos» + «Toca el corazón de un canto para guardarlo y tenerlo a mano.»), y `<Link href="/buscar" className="mt-4 inline-flex h-11 items-center rounded-full border border-borde-fuerte px-5 text-[13.5px] font-semibold">Ver todos</Link>`.
- [ ] **Step 5: Verificar** — `npm test && npm run build`; en la app a 360 px: `/buscar` (todas), `/buscar?filtro=guardadas`, `/buscar?filtro=momento`, `/buscar?q=zzz` (vacío) y `/buscar?q=comunion` sin errores ni scroll horizontal; el enlace a la lectura conserva `?desde=buscar&q=`.
- [ ] **Step 6: Commit** — `git add lib/motores/momentos.ts lib/motores/momentos.test.ts app/buscar/page.tsx && git commit -m "feat(escenario): Buscar con filtros, orden litúrgico y estado vacío"`.

---

### Task 5: Perfil Escenario y ruta de ficha

**Files:**
- Create: `app/mi-perfil/ficha/page.tsx`, `app/mi-perfil/fila-tema.tsx`, `app/mi-perfil/interruptor-acordes.tsx`
- Modify: `app/mi-perfil/page.tsx`, `app/mi-perfil/tamano-letra.tsx`, `app/componentes/boton-salir.tsx`, `lib/motores/tamano-letra.ts`, `lib/motores/tamano-letra.test.ts`
- Delete (tras verificar que nadie más los importa): `app/mi-perfil/selector-nivel.tsx`, `app/mi-perfil/tarea-lectura.tsx`
- Test: `lib/motores/tamano-letra.test.ts`

**Interfaces:**
- Produces:
  - `lib/motores/tamano-letra.ts`: `export const NOMBRES_TAMANO: Record<TamanoDeLetra, string> = { pequeno: 'Pequeño', regular: 'Regular', grande: 'Grande' }`.
  - `app/mi-perfil/fila-tema.tsx`: `export default function FilaTema({ temaInicial }: { temaInicial: Tema })` — botón `min-h-11 w-full` que al tocar aplica `siguienteTema`, actualiza `document.documentElement.dataset.tema`, la cookie `COOKIE_TEMA` y el `meta[name="theme-color"]`, y muestra el nombre `NOMBRES_TEMA[tema]` a la derecha con `ChevronRight`/`IconoSeguir`; estado local `useState<Tema>(temaInicial)`.
  - `app/mi-perfil/interruptor-acordes.tsx`: `export default function InterruptorAcordes({ mostrarAcordes }: { mostrarAcordes: boolean })` — botón `role="switch" aria-checked` que hace `useOptimistic` + `guardarMostrarAcordes(!actual)` (de `@/app/repertorio/[cantoId]/acciones`) + `router.refresh()`, pista/bloque como el switch Escenario (encendido `bg-texto` con perilla `bg-fondo ml-auto`; apagado `border border-borde-fuerte bg-superficie` con perilla `bg-texto-tenue`), texto «Acordes en la lectura».
  - `app/componentes/boton-salir.tsx`: props opcionales `{ texto?: string; className?: string }` con valores por defecto actuales (`'Salir de este teléfono'`, clases actuales) para reusarlo como fila destructiva.
- Consumes: `guardarTamanoLetra` de `@/app/repertorio/[cantoId]/acciones` (ya usado por `TamanoLetra`); lectura del tema en el servidor con `cookies()` + `esTema`.

- [ ] **Step 1: Test que falla** — agregar a `lib/motores/tamano-letra.test.ts`:

```ts
test('nombres visibles de los presets', () => {
  expect(NOMBRES_TAMANO).toEqual({ pequeno: 'Pequeño', regular: 'Regular', grande: 'Grande' })
})
```

(importar `NOMBRES_TAMANO` en el import del test). Correr `npx vitest run lib/motores/tamano-letra.test.ts` → FAIL.
- [ ] **Step 2: Implementar `NOMBRES_TAMANO`** en `lib/motores/tamano-letra.ts` → test PASS.
- [ ] **Step 3: Crear `app/mi-perfil/ficha/page.tsx`** — copiar de `app/mi-perfil/page.tsx` el bloque de ficha: `obtenerSesion` + redirects, `miFicha(sesion.coroActivo.id)`, `edadEn(ficha?.fechaNacimiento ?? null, hoyISO())`, `<FormularioFicha ficha={ficha} />`, y los estados sin coro/sin permiso de edición; cabecera `<CabeceraEscenario sesion={sesion} />`, `<Link href="/mi-perfil" …>` «Perfil» con `IconoVolver`, `h1.titulo-pantalla` «Mi ficha». `metadata = { title: 'Mi ficha · Cantoral' }`.
- [ ] **Step 4: Reescribir `app/mi-perfil/page.tsx`** según el spec §4:
  - Cabecera Escenario; `h1.titulo-pantalla` «Perfil».
  - Fila de identidad (`Link` a `/mi-perfil/ficha` si `puede(sesion.sujeto, 'editar_ficha_propia')` y hay coro; si no, `div`): círculo `size-14 bg-acento text-sobre-acento text-[21px] font-extrabold` con inicial (`(sesion.nombre ?? sesion.email).slice(0,1).toUpperCase()`), nombre `text-[18px] font-bold`, coro `text-[13px] text-texto-tenue`, `IconoSeguir`.
  - Secciones con `h2` `mt-5 text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase` y grupos `divide-y divide-borde border-b border-borde`; cada fila `flex min-h-11 w-full items-center gap-3 py-3 text-left`.
  - **Lectura**: `<FilaTema temaInicial={tema} />` (tema leído en el servidor con `(await cookies()).get(COOKIE_TEMA)` y `esTema`), `<TamanoLetra … />` (ver Step 5), `<InterruptorAcordes mostrarAcordes={preferencias.mostrarAcordes} />`, `<InterruptorLecturas prendido={preferencias.mostrarLecturas} />` solo si es miembro con `guardar_preferencia_propia`.
  - **Tu actividad**: Historial siempre (`IconoHistorial`), Sugerencias si `puede(sesion.sujeto, 'ver_sugerencias')` (`IconoSugerencias`).
  - **Tu cuenta**: Mi ficha (si puede editar; `IconoPerfil`), Coro (director → `/coro`; `sesion.coros.length > 1` → `/coros` «Cambiar de coro»; `IconoCambiar`), Cerrar sesión: `<BotonSalir texto="Cerrar sesión" className="tactil flex min-h-11 w-full items-center gap-3 rounded-2xl border border-borde-fuerte px-4 py-3.5 text-left text-peligro" />`.
  - **Dirección** (si `rolLocal === 'director'`): filas a `/misas` (`IconoMisas` «Misas»), `/repertorio` (`IconoRepertorio` «Todas las canciones»), `/coro` (`IconoCoro` «Mi coro»), `/herramientas` (`IconoMezcla` «Herramientas»). Admin sin coro: fila «Cuentas y coros» → `/admin/perfiles`.
  - Borrar los usos e imports de `SelectorNivel` y `TareaLectura`; `grep -rn "selector-nivel\|tarea-lectura" app` debe salir vacío y entonces borrar ambos archivos. `metadata = { title: 'Perfil · Cantoral' }`.
- [ ] **Step 5: Restyle de `app/mi-perfil/tamano-letra.tsx`** — conservar la lógica (`useOptimistic`, `guardarTamanoLetra`, `cambiarTamano`, error, vista previa) y cambiar solo la presentación: fila con etiqueta «Tamaño de letra» + valor `NOMBRES_TAMANO[presetDePixeles(optimista)]`, botones `BotonIcono` de 44px (ya lo son) y texto `aria-live` con el nombre del preset y los píxeles; mantener la vista previa debajo de la fila. Quitar el `<section className="mt-10 border-t …">` y `TituloSeccion` para encajar en la sección «Lectura».
- [ ] **Step 6: Verificar** — `npm test && npm run build && npm run lint`; en la app a 360 px: `/mi-perfil` muestra secciones y tema cicla (cookie), tamaño de letra guarda y refresca, acordes guarda, `/mi-perfil/ficha` edita ficha y la barra marca Perfil en ambas; como director aparece «Dirección»; admin sin coro ve «Cuentas y coros».
- [ ] **Step 7: Commit** — `git add app/mi-perfil lib/motores/tamano-letra.ts lib/motores/tamano-letra.test.ts app/componentes/boton-salir.tsx && git commit -m "feat(escenario): Perfil con secciones, tema, tamaño y acordes"`.

---

### Task 6: Verificación integral a 360 px y cierre de documentación

**Files:**
- Modify: `docs/DESIGN.md` (si quedó algo pendiente del paso de tokens)
- Create temporal: `app/.tmp-escenario-verificar.mjs` (borrar al terminar)

**Interfaces:** Consumes todas las anteriores.

- [ ] **Step 1: Suite completa** — `npm test && npm run lint && npm run build` → todo verde (esperado: tests actuales + los nuevos de `tema`, `navegacion`, `portada-misa`, `momentos`, `tamano-letra`).
- [ ] **Step 2: Levantar la app** — Supabase local (`supabase start` si no está) y `npm run dev -- -p 3001` en segundo plano; usuarios `musico@cantoral.local`, `director@cantoral.local`, `admin@cantoral.local` con `SEED_PASSWORD` (ver README).
- [ ] **Step 3: Playwright headless a 360×780** (script temporal con `playwright` de `app/node_modules`, Chromium de `~/Library/Caches/ms-playwright/`): iniciar sesión por rol y recorrer:
  - Miembro: `/`, `/buscar`, `/buscar?filtro=guardadas`, `/buscar?filtro=momento`, `/buscar?q=zzz`, `/mi-perfil`, `/mi-perfil/ficha`, `/repertorio/<primer canto>`. Verificar: barra con exactamente «Mi misa», «Buscar», «Perfil»; ninguna etiqueta de nivel/rol visible; `document.documentElement.scrollWidth <= 360`; `console` sin errores; botones de las pantallas nuevas con alto ≥44; ningún texto visible <12px; `h1` de Mi misa con `font-size` 42px y `font-family` Archivo.
  - Director: `/` y `/misas` → barra «Hoy», «Misas», «Perfil»; `/coro` y `/repertorio` siguen accesibles; `/mi-perfil` muestra «Dirección».
  - Admin: `/admin/perfiles` → barra «Cuentas y coros», «Más».
  - Guardar capturas en `/private/tmp/escenario-*.png` y revisarlas con Read; arreglar cualquier desborde o error antes de seguir.
- [ ] **Step 4: Revisar temas** — con `?tema`/cookie, comprobar en Playwright que tema claro y alto siguen pintando sin errores y con contraste legible en `/` y `/mi-perfil` (cambiar `document.documentElement.dataset.tema` en la página).
- [ ] **Step 5: Borrar el script temporal** y actualizar `docs/DESIGN.md` si falta documentar tokens, Archivo, la excepción de etiquetas de 12px y el borde de control `#85745f`.
- [ ] **Step 6: Commit** — `git add docs/DESIGN.md && git commit -m "docs(escenario): DESIGN.md de la dirección Escenario — Fase 1"` (si no hay cambios de docs, omitir).

---

## Self-Review (hecho al escribir el plan)

- **Cobertura del spec Fase 1**: tokens/tipografía → Task 1; nav → Task 2; cabecera + Mi misa → Task 3; Buscar → Task 4; Perfil + ficha → Task 5; verificación/DESIGN → Task 6. Fases 2–3 quedan declaradas fuera en el spec.
- **Tipos**: `DestinoNavId`/`destinosDeNav` solo en Task 2; `AccionDeMisa`/`accionPrincipal` en Task 3; `gruposEnOrdenLiturgico` en Task 4; `NOMBRES_TAMANO`/`NOMBRES_TEMA` en Tasks 1 y 5. Nombres coinciden con los existentes verificados (`guardarMostrarAcordes`, `guardarTamanoLetra`, `tonalidadDeLaFila`, `repertorioPorMomento`, `buscarCantos`, `favoritosDelCoro`, `BotonFavorito`, `BotonSalir`, `Inscripcion simple`).
- **Revisión de Review Focus**: cada una de las 5 condiciones tiene test (Tasks 2–4) o paso explícito de Playwright (Tasks 3, 5 y 6).
- **Proporción**: sin cuerpos de función transcriptos; solo firmas, valores y aserciones.
