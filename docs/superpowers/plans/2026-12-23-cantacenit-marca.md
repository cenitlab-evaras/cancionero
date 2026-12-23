# CantaCenit: nombre y logo — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que la app se llame CantaCenit y tenga su ícono (arcos de Cenit Lab + cruz) en el teléfono, la pestaña y la apertura, sin tocar el logo del coro dentro de la app.

**Architecture:** un SVG fuente versionado genera los PNG con `sharp` (ya instalado por Next) desde `scripts/generar-iconos.mjs`; el nombre visible vive en una constante única `NOMBRE_APP` que usan metadatos, manifiesto y textos; los textos del bot cambian la frase pero conservan el código `CANCIONERO-<ORIGEN>` que lee crm-mj.

**Tech Stack:** Next.js 16 (metadata API, `app/manifest.ts`, `app/icon.png`/`app/apple-icon.png`), sharp, vitest.

**Spec:** `docs/superpowers/specs/2026-12-23-cantacenit-marca-design.md`

## Global Constraints

- Nombre exacto: `CantaCenit` (C y C mayúsculas, sin espacio).
- Colores: oro `#C6A35B` (arco izquierdo, «Canta»), azul `#8FA8CE` (arco derecho, «Cenit»), cruz crema `#FBF6EA`, fondo del ícono `#0b0a08` (`COLOR_BARRA.oscuro` de `lib/motores/tema.ts`).
- Trazos de los arcos, iguales a la apertura: `M28 98 C 33 54, 50 30, 60 22` y `M92 98 C 87 54, 70 30, 60 22`, ancho 7.5, extremos redondos; cruz `M60 -8 V 38` y `M47 8 H 73` (en el ícono se baja todo para que la cruz quepa dentro del viewBox).
- No cambian: el código `CANCIONERO-<ORIGEN>` del QR, rutas `/api/cancionero/*`, claves `cancionero:*` de localStorage, la plantilla Meta `cancionero_solicitud`, `desdeElCancionero` y toda mención al cancionero en papel/PDF (p. ej. el campo «Cancionero» de `formulario-canto.tsx`, que es la fuente del canto).
- La cabecera sigue mostrando el logo y nombre del coro; solo el respaldo sin coro pasa a CantaCenit.

## Review Focus

1. QR ya impreso con la frase vieja: crm-mj debe seguir desviándolo → el test de `bot-enlace` afirma que el texto nuevo contiene `(código CANCIONERO-SANJOSE)`.
2. Android recorta el ícono maskable en círculo: la cruz y los arcos deben quedar dentro del 80 % central → el ícono maskable es un PNG aparte con margen, no el mismo 512.
3. Tema claro: la apertura en `claro` debe seguir leyéndose (la cruz ya cambia a `text-acento`; el logotipo nuevo en oro/azul sobre papel claro se revisa en la verificación a 360 px en ambos temas).
4. Un título de pestaña olvidado con «· Cancionero» → un `grep` de verificación final que debe devolver solo las excepciones listadas.
5. Caché del service worker / del iPhone mostrando el ícono viejo: no se puede probar en código; va en el aviso al dueño.

---

### Task 1: Ícono fuente y PNG generados

**Files:**
- Create: `public/marca/cantacenit.svg` (ícono cuadrado 512, fondo oscuro, arcos + cruz)
- Create: `public/marca/cantacenit-maskable.svg` (mismo dibujo al 70 % centrado)
- Create: `scripts/generar-iconos.mjs`
- Replace (generados): `public/iconos/icono-192.png`, `public/iconos/icono-512.png`, `app/apple-icon.png` (180), `app/icon.png` (64)
- Create (generado): `public/iconos/icono-maskable-512.png`
- Delete: `app/favicon.ico` (lo reemplaza `app/icon.png`, que Next enlaza solo)
- Modify: `package.json` (script `"marca:iconos": "node scripts/generar-iconos.mjs"`)

- [ ] **Step 1:** Escribir los dos SVG con los trazos de Global Constraints (viewBox `0 0 120 120`, dibujo desplazado `translate(0,12)` para que la cruz entre; el maskable con `transform="translate(18 18) scale(0.7)"` y fondo a sangre completa).
- [ ] **Step 2:** Escribir `scripts/generar-iconos.mjs`: con `sharp(svg, { density: 384 }).resize(n, n).png()` produce los cinco PNG listados (192, 512, maskable 512, apple 180, icon 64).
- [ ] **Step 3:** Correr `npm run marca:iconos` y abrir los PNG con Read: se ven los arcos oro/azul que se juntan y la cruz crema, sin cortes; el maskable tiene margen.
- [ ] **Step 4:** Borrar `app/favicon.ico`.
- [ ] **Step 5:** Commit `Marca: ícono CantaCenit (arcos y cruz)`.

### Task 2: Nombre único y metadatos

**Files:**
- Create: `lib/marca.ts` — `export const NOMBRE_APP = 'CantaCenit'` y `export const tituloDe = (pantalla: string) => \`${pantalla} · ${NOMBRE_APP}\``
- Create: `lib/marca.test.ts`
- Modify: `app/layout.tsx:44,48`, `app/manifest.ts` (nombre, comentario del ícono, ícono maskable apunta a `/iconos/icono-maskable-512.png`), y cada `metadata = { title: 'X · Cancionero' }` de las ~35 páginas listadas por `grep -rn "· Cancionero" app`.

- [ ] **Step 1: test que falla**

```ts
import { expect, test } from 'vitest'
import { NOMBRE_APP, tituloDe } from './marca'
test('el nombre de la app', () => expect(NOMBRE_APP).toBe('CantaCenit'))
test('título de pestaña', () => expect(tituloDe('Misas')).toBe('Misas · CantaCenit'))
```

- [ ] **Step 2:** `npx vitest run lib/marca.test.ts` → FAIL (no existe el módulo).
- [ ] **Step 3:** Crear `lib/marca.ts`; reemplazar los títulos por `tituloDe('…')` (o el nombre directo en `layout`/`manifest`).
- [ ] **Step 4:** `npx vitest run lib/marca.test.ts` PASS y `grep -rn "· Cancionero" app` vacío.
- [ ] **Step 5:** Commit `Marca: la app se llama CantaCenit en títulos y manifiesto`.

### Task 3: Textos visibles y bot

**Files:**
- Modify: `app/componentes/apertura-cantoral.tsx` (logotipo: `<span class="text-[#C6A35B]">Canta</span><span class="text-[#8FA8CE]">Cenit</span>` en lugar de «Cancionero»; en `claro` el oro baja a `claro:text-acento` si no contrasta; comentario de cabecera actualizado)
- Modify: `app/componentes/cabecera.tsx:23,61,80` (respaldo sin coro → `NOMBRE_APP`)
- Modify: `app/esperando-aprobacion/page.tsx:48,56`, `app/componentes/feedback/hoja-feedback.tsx:452`, `app/admin/solicitudes/piezas.tsx:37`, `app/admin/solicitudes/page.tsx:54`
- Modify: `lib/motores/bot-enlace.ts:29` → `Hola, quiero conocer CantaCenit 🎶 (código CANCIONERO-${origen})`
- Modify: `lib/motores/aviso-descarte.ts:30` → «…no podemos sumarte a CantaCenit…»
- Modify: `lib/bot/guion.ts:14,25` → «Soy el asistente de CantaCenit, la app de cantos para coros…», «¿Cómo llegaste a CantaCenit?»
- Test: `lib/motores/bot-enlace.test.ts`, `lib/motores/aviso-descarte.test.ts`, `lib/motores/bot-perfil.test.ts`

- [ ] **Step 1:** Actualizar primero los tests a los textos nuevos; en `bot-enlace.test.ts` el esperado es `'Hola, quiero conocer CantaCenit 🎶 (código CANCIONERO-SANJOSE)'` y se agrega `expect(texto).toContain('(código CANCIONERO-SANJOSE)')` con un comentario: crm-mj desvía por ese código.
- [ ] **Step 2:** `npm test` → fallan esos tests.
- [ ] **Step 3:** Cambiar los textos de los motores y de la UI listados.
- [ ] **Step 4:** `npm test` en verde.
- [ ] **Step 5:** Verificación de menciones: `grep -rn "Cancionero" app lib | grep -v "desdeElCancionero\|Cancionero Misionero\|Cancionero Catolico\|formulario-canto"` solo puede devolver comentarios que hablan del cancionero en papel o de la integración (`route.ts`, `avisar.ts`: cambiar «el Cancionero» por «CantaCenit» también en esos comentarios).
- [ ] **Step 6:** Commit `Marca: textos visibles y bot dicen CantaCenit`.

### Task 4: Verificación corriendo la app

- [ ] **Step 1:** `npx tsc --noEmit -p .`, `npm run lint`, `npm test` limpios.
- [ ] **Step 2:** Relanzar `next dev -p 3002`; con Playwright a 360×740 (tema oscuro y claro): apertura muestra el ícono y «CantaCenit» bicolor con el nombre del coro; `/manifest.webmanifest` trae `name: "CantaCenit"` y el ícono maskable; `/apple-icon.png` y `/icon.png` responden 200 con el dibujo nuevo; la cabecera del director sigue con el escudo del coro; el `<title>` de `/repertorio` es `Canciones · CantaCenit`.
- [ ] **Step 3:** Pedir visto bueno al dueño antes de unir a `main` y subir; avisarle que en el iPhone hay que borrar y volver a agregar la app para ver el ícono nuevo.
