# Acordes básicos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Botón «Básico» por canto en la lectura que muestra cada acorde simplificado, en el mismo tono, y se recuerda por persona y canto.

**Architecture:** Motor puro `lib/motores/acorde-basico.ts` aplicado al leer, después de transponer (`basico(transponer(cifrado, n))`); los diagramas salen de ese mismo cifrado. La bandera vive en `preferencias_lectura.basico` (RLS existente: cada uno su fila). La barra de lectura (`barra-lectura-escenario.tsx`) suma el botón; vale en `/repertorio/[cantoId]` y en `/misas/[id]/[filaId]`.

**Tech Stack:** Next.js 16 · Supabase · zod · vitest · Playwright local (puerto 3002).

**Spec:** `docs/superpowers/specs/2026-12-25-acordes-basicos-design.md`

## Global Constraints

- El cifrado guardado no cambia nunca; la simplificación es solo al pintar.
- Séptimas simples se quedan (`G7`, `Am7`, `E7`); `7M`/`maj7`, `9`, `11`, `13`, `sus2`, `sus4`, `add9`, `6` se quitan; el bajo `/X` se quita; `dim`, `°`, `m7b5`, `ø` → menor; `aug`, `+` → mayor.
- Lo que no es acorde reconocible queda igual (mismo criterio que `transponerAcorde`).
- Con «Básico» encendido, «Corregir este acorde» no se monta.
- UI en español, tuteo; botón de 44 px; marcado igual que el auto scroll encendido; nada en ámbar salvo el acorde.

## Review Focus

- Acordes con bemol o sostenido y sufijo (`Bbmaj7`, `F#m7b5`, `C#sus4/G#`) → `Bb`, `F#m`, `C#`.
- Acordes en `{comment:}` u otras directivas entre corchetes → se simplifican igual que `transponer` (misma regex).
- `Básico` + transposición: subir 2 semitonos con Básico encendido sigue simplificando (orden transponer → básico).
- Encender Básico en un canto sin fila previa en `preferencias_lectura` no pisa la transposición (queda 0) y apagarlo no borra una transposición guardada.
- Misa con tono fijado por el director: Básico funciona igual (es de la persona, no de la misa).

---

### Task 1: Motor `acordeBasico` / `basico`

**Files:**
- Create: `lib/motores/acorde-basico.ts`
- Test: `lib/motores/acorde-basico.test.ts`

**Interfaces:**
- Produces: `acordeBasico(acorde: string): string` y `basico(cifrado: string): string` (aplica `acordeBasico` a todo `[...]`, misma regex que `transponer`).

- [ ] **Step 1: Test** — tabla `it.each`:
  `C7M→C, Cmaj7→C, Gsus4→G, Asus2→A, Dadd9→D, Em9→Em, A6→A, D/F#→D, C/G→C, G7→G7, Am7→Am7, E7→E7, Bdim→Bm, B°→Bm, F#m7b5→F#m, Bø→Bm, Caug→C, C+→C, Bbmaj7→Bb, C#sus4/G#→C#, Am→Am, N.C.→N.C., x→x, ''→''`.
  Además: idempotente (`acordeBasico(acordeBasico(a)) === acordeBasico(a)` para toda la tabla); `basico('[C7M]Hola [D/F#]mundo')` → `'[C]Hola [D]mundo'`; la letra fuera de corchetes no cambia.
- [ ] **Step 2:** `npx vitest run lib/motores/acorde-basico.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3:** Implementar. Raíz con `/^([A-G](?:#|b)?)(.*)$/`; sufijo: menor si empieza en `m` (no `maj`) o es disminuido; conserva `7` solo si el sufijo es exactamente `7` o `m7`.
- [ ] **Step 4:** test → PASS.
- [ ] **Step 5:** commit `Motor: acordes básicos`.

### Task 2: Bandera `basico` en `preferencias_lectura`

**Files:**
- Create: `supabase/migrations/20261225020000_preferencias_basico.sql` (`alter table public.preferencias_lectura add column basico boolean not null default false;`)
- Modify: `supabase/seed/verificar-rls.ts` (casos: musico guarda `basico=true` en su fila; director no ve ni cambia la de musico)
- Modify: `lib/datos/repertorio.ts` — `obtenerTransposicion` pasa a `obtenerPreferenciaLectura(cantoId): Promise<{ transposicion: number; basico: boolean }>` (actualizar sus llamadas)
- Modify: `app/repertorio/[cantoId]/acciones.ts` — nueva `guardarBasico(raw: { cantoId; coroId; basico: boolean })`, mismo patrón que `guardarTransposicion` (upsert solo con `basico`, sin tocar `transposicion`)

- [ ] **Step 1:** Agregar los casos al verificador; aplicar migración en local (`docker exec -i supabase_db_cantoral psql -U postgres < archivo`).
- [ ] **Step 2:** `npm run verificar:rls:local` → todo en verde (antes 233/233; con los 4 casos nuevos, 237/237).
- [ ] **Step 3:** `npx tsc --noEmit -p .` limpio.
- [ ] **Step 4:** commit `Preferencia: acordes básicos por canto`.

### Task 3: Botón y pintado

**Files:**
- Modify: `app/componentes/barra-lectura-escenario.tsx` — prop `basico: boolean`; botón «Básico» (`aria-pressed`, optimista, llama `guardarBasico`, `router.refresh()`)
- Modify: `app/repertorio/[cantoId]/page.tsx` y `app/misas/[id]/[filaId]/page.tsx` — `cifradoEnPantalla = basicoActivo ? basico(transponer(...)) : transponer(...)`; pasar `basico` a la barra; no montar `CorregirAcorde` si `basicoActivo`

- [ ] **Step 1:** Implementar; reiniciar `next dev -p 3002`.
- [ ] **Step 2:** Playwright local a 360 px (musico y director): encender Básico en un canto con `D/F#`/`7M` → el cifrado muestra la versión básica y los diagramas también; subir un semitono → sigue básico; recargar → sigue encendido; apagar → vuelve el original; en una misa funciona igual; sin scroll horizontal. Con director, Corregir no aparece con Básico encendido.
- [ ] **Step 3:** `npx vitest run`, `npx eslint app lib`, `npx next build` en verde.
- [ ] **Step 4:** commit `Lectura: botón Básico`.
