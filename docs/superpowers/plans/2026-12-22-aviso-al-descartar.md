# Aviso por WhatsApp al descartar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Al descartar una solicitud, el admin puede avisar a la persona por WhatsApp (dentro de 24 h) o abrir su propio WhatsApp con el texto listo.

**Architecture:** Motor puro en el Cancionero decide la ventana de 24 h, el texto y el enlace `wa.me`. La server action `descartarSolicitud` cierra la solicitud y, si se pidió, llama a un endpoint firmado nuevo de crm-mj (`POST /api/cancionero/avisar`) que envía con `enviarWhatsApp`. El descarte nunca depende del aviso.

**Tech Stack:** Next.js 16 (ambos repos), Supabase + RLS, zod 4, Vitest, HMAC sha256.

**Spec:** `docs/superpowers/specs/2026-12-22-aviso-al-descartar-design.md`

## Global Constraints

- Texto exacto: `Hola {nombre}, gracias por escribirnos 🙏 Por ahora no podemos sumarte al Cancionero. Si más adelante quieres intentarlo, escanea el código QR de nuevo.`
- Ventana: 24 h desde `bot_conversacion.updated_at` (último mensaje de la persona).
- Firma: header `x-cancionero-firma` = HMAC-SHA256 hex del cuerpo crudo con `CANCIONERO_BOT_SECRETO` (mismo esquema que `lib/bot/firma.ts` / `crm-mj lib/whatsapp/cancionero.ts`).
- Env nueva en el Cancionero: `CRM_MJ_URL=https://crm.modjourney.cl`. Sin ella, el aviso falla limpio (no rompe el descarte).
- UI en español de Chile, tuteo; táctil ≥ 44 px; error junto a su botón; sin IA.
- crm-mj se trabaja en una rama desde `origin/main` y se mergea a `main` y a `integracion-total` (Dokploy despliega `integracion-total`). Desplegar crm-mj antes que el Cancionero.

## Review Focus

- Solicitud sin `conversacion_id` (creada a mano o conversación borrada) → ventana cerrada, se ofrece `wa.me`.
- Teléfono con `+`, espacios o guiones → `wa.me` y crm-mj usan solo dígitos.
- Nombre nulo → el texto saluda «Hola,» sin «null» (prueba en Task 1).
- `CRM_MJ_URL` sin configurar o crm-mj caído/lento (> 5 s) → descarte hecho, aviso «No se pudo avisarle».
- Doble clic en «Sí, descartar» → `cerrar` ya es idempotente; el aviso solo se envía si el cierre afectó la fila.

---

### Task 1: Motor del aviso (Cancionero)

**Files:**
- Create: `lib/motores/aviso-descarte.ts`
- Test: `lib/motores/aviso-descarte.test.ts`

**Interfaces:**
- Produces:
  - `VENTANA_WHATSAPP_MS = 24 * 60 * 60 * 1000`
  - `ventanaWhatsApp(ultimoMensaje: string | null, ahora: Date): { abierta: boolean; hasta: Date | null }`
  - `textoAvisoDescarte(nombre: string | null): string`
  - `enlaceWhatsApp(telefono: string, texto: string): string`

- [ ] **Step 1: Write the failing tests**

```ts
const ahora = new Date('2026-12-22T12:00:00Z')
test('abierta dentro de 24 h, con su hora de cierre', () => {
  expect(ventanaWhatsApp('2026-12-21T13:00:00Z', ahora)).toEqual({ abierta: true, hasta: new Date('2026-12-22T13:00:00Z') })
})
test('cerrada justo a las 24 h y después', () => {
  expect(ventanaWhatsApp('2026-12-21T12:00:00Z', ahora).abierta).toBe(false)
})
test('sin último mensaje: cerrada', () => {
  expect(ventanaWhatsApp(null, ahora)).toEqual({ abierta: false, hasta: null })
})
test('fecha inválida: cerrada', () => {
  expect(ventanaWhatsApp('no-es-fecha', ahora).abierta).toBe(false)
})
test('texto con nombre', () => {
  expect(textoAvisoDescarte('Ana')).toBe('Hola Ana, gracias por escribirnos 🙏 Por ahora no podemos sumarte al Cancionero. Si más adelante quieres intentarlo, escanea el código QR de nuevo.')
})
test('texto sin nombre ni espacios de más', () => {
  expect(textoAvisoDescarte(null)).toMatch(/^Hola, gracias/)
  expect(textoAvisoDescarte('  ')).toMatch(/^Hola, gracias/)
})
test('enlace wa.me con solo dígitos y texto codificado', () => {
  expect(enlaceWhatsApp('+56 9 1234-5678', 'Hola Ana 🙏')).toBe('https://wa.me/56912345678?text=Hola%20Ana%20%F0%9F%99%8F')
})
```

- [ ] **Step 2:** `npx vitest run lib/motores/aviso-descarte.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3:** Implementar las cuatro exportaciones. `abierta` = `ahora < ultimo + VENTANA` (estricto). `encodeURIComponent` para el texto.
- [ ] **Step 4:** mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(solicitudes): motor del aviso al descartar`.

### Task 2: Columna y lectura del último mensaje (Cancionero)

**Files:**
- Create: `supabase/migrations/20261222000000_aviso_descarte.sql`
- Modify: `lib/datos/solicitudes.ts` (`SolicitudDetalle`, `solicitud()`)

**Interfaces:**
- Produces: `SolicitudDetalle` gana `avisoDescarteEn: string | null` y `ultimoMensajeEn: string | null` (de `bot_conversacion.updated_at` vía `conversacion_id`; `null` si no hay conversación).

- [ ] **Step 1:** Migración: `alter table public.solicitud add column aviso_descarte_en timestamptz;` con comentario (RLS ya activa; la política `solicitud_admin` cubre la columna; sin derivados).
- [ ] **Step 2:** Aplicar en la base local: `docker exec -i supabase_db_cantoral psql -U postgres < supabase/migrations/20261222000000_aviso_descarte.sql` → `ALTER TABLE`.
- [ ] **Step 3:** En `solicitud()`, leer `aviso_descarte_en` y el `updated_at` de la conversación (join embebido `bot_conversacion(updated_at)` por `conversacion_id`).
- [ ] **Step 4:** `npx tsc --noEmit -p .` limpio; `npm run verificar:rls` sigue en verde.
- [ ] **Step 5:** Commit `feat(solicitudes): columna aviso_descarte_en y último mensaje en el detalle`.

### Task 3: Cliente firmado hacia crm-mj (Cancionero)

**Files:**
- Create: `lib/bot/avisar.ts`
- Test: `lib/bot/avisar.test.ts`

**Interfaces:**
- Consumes: `firmar(cuerpo, secreto)` de `lib/bot/firma.ts`.
- Produces: `avisarPorWhatsApp(telefono: string, texto: string, deps?: { env?: Record<string, string | undefined>; fetch?: typeof fetch }): Promise<{ ok: true } | { ok: false; motivo: string }>`

- [ ] **Step 1: Write the failing tests** (con `fetch` falso)
  - envía `POST ${CRM_MJ_URL}/api/cancionero/avisar` con cuerpo `{"telefono":"56912345678","texto":"…"}` y `x-cancionero-firma === firmar(cuerpo, secreto)`;
  - respuesta `200 {ok:true}` → `{ ok: true }`;
  - sin `CRM_MJ_URL` o sin `CANCIONERO_BOT_SECRETO` → `{ ok: false }` sin llamar a `fetch`;
  - `500`, `{ok:false}` o `fetch` que lanza → `{ ok: false, motivo }`.
- [ ] **Step 2:** `npx vitest run lib/bot/avisar.test.ts` → FAIL.
- [ ] **Step 3:** Implementar; teléfono a solo dígitos; `signal: AbortSignal.timeout(5000)`; nunca lanza.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat(bot): cliente firmado para avisar por WhatsApp vía crm-mj`.

### Task 4: Endpoint `POST /api/cancionero/avisar` (crm-mj)

**Files (repo crm-mj, rama `aviso-descarte-cancionero` desde `origin/main`):**
- Create: `app/src/app/api/cancionero/avisar/route.ts`
- Test: `app/src/app/api/cancionero/avisar/route.test.ts`

**Interfaces:**
- Consumes: `enviarWhatsApp(telefono, texto)` de `lib/whatsapp/enviar.ts`; verificación HMAC en tiempo constante (mismo secreto `CANCIONERO_BOT_SECRETO`).
- Produces: `200 { ok: true }` · `401` firma inválida/ausente · `400` cuerpo inválido (zod: `telefono` dígitos 8–15, `texto` 1–1000) · `502 { ok: false, motivo }` si Meta rechaza.

- [ ] **Step 1: Write the failing tests** (mock de `enviarWhatsApp`): firma válida → envía y 200; firma mala → 401 sin enviar; sin secreto configurado → 401; cuerpo inválido → 400; envío fallido → 502. No toca `leads_mj` ni el desvío.
- [ ] **Step 2:** `cd app && npx vitest run src/app/api/cancionero/avisar` → FAIL.
- [ ] **Step 3:** Implementar leyendo el cuerpo crudo (`await req.text()`) antes de parsear.
- [ ] **Step 4:** → PASS; `npx tsc --noEmit` y la suite completa en verde.
- [ ] **Step 5:** Commit; merge a `main` y a `integracion-total`; push (con aprobación del dueño). Verificar en Dokploy que `integracion-total` desplegó.

### Task 5: La action avisa al descartar (Cancionero)

**Files:**
- Modify: `app/admin/solicitudes/acciones.ts` (`Descartar`, `descartarSolicitud`, `leerPendiente`)

**Interfaces:**
- Consumes: Task 1 (`ventanaWhatsApp`, `textoAvisoDescarte`), Task 3 (`avisarPorWhatsApp`).
- Produces: `descartarSolicitud({ solicitudId, nota, avisar: boolean })` → `{ ok: true; whatsapp: 'enviado' | 'fallo' | 'no' }` o el error de siempre.

- [ ] **Step 1:** `Descartar` gana `avisar: z.boolean().default(false)`. `leerPendiente` devuelve también `telefono`, `nombre` y `ultimoMensajeEn`.
- [ ] **Step 2:** Tras `cerrar` OK: si `avisar` y `ventanaWhatsApp(ultimoMensajeEn, new Date()).abierta` → `avisarPorWhatsApp`; si OK, `update solicitud set aviso_descarte_en = now()`. Ventana cerrada o envío fallido → `whatsapp: 'fallo'`. Sin `avisar` → `'no'`.
- [ ] **Step 3:** `npx tsc --noEmit -p .` y `npm test` en verde.
- [ ] **Step 4:** Commit `feat(solicitudes): descartar puede avisar por WhatsApp`.

### Task 6: UI del panel Descartar y de la ficha resuelta (Cancionero)

**Files:**
- Modify: `app/admin/solicitudes/[id]/acciones-solicitud.tsx`, `app/admin/solicitudes/[id]/page.tsx`

**Interfaces:**
- Consumes: Task 1 (`ventanaWhatsApp`, `textoAvisoDescarte`, `enlaceWhatsApp`), Task 2 (`ultimoMensajeEn`, `avisoDescarteEn`), Task 5 (`whatsapp`).
- Produces: props nuevas de `AccionesSolicitud`: `telefono: string`, `nombre: string | null`, `ultimoMensajeEn: string | null`.

- [ ] **Step 1:** Panel abierto (ventana con `new Date()` del cliente): casilla «Avisarle por WhatsApp · hasta las HH:MM» (hora local, `es-CL`), marcada por defecto, `<label>` de fila completa `min-h-11`; debajo el texto exacto en `text-texto-tenue`. La explicación del panel pasa a «Se cierra sin invitar.» + según la casilla.
- [ ] **Step 2:** Ventana cerrada: sin casilla; «Pasaron más de 24 h desde su último mensaje; WhatsApp ya no deja escribirle desde aquí.» + enlace-botón «Escribirle desde mi WhatsApp» (`enlaceWhatsApp`, `target="_blank" rel="noopener noreferrer"`, `clasesBotonIcono('borde', 'w-full text-sm')`).
- [ ] **Step 3:** Confirmación: «¿Descartar la solicitud de {X}? Le escribiremos por WhatsApp.» / «… No se le avisará.» Envía `avisar` a la action.
- [ ] **Step 4:** Resultado: `enviado` → «Solicitud descartada. Le avisamos por WhatsApp.»; `fallo` → además aviso en `text-acento` «No se pudo avisarle por WhatsApp.» + el mismo enlace-botón (que debe quedar visible: no lo ocultes con la vista «solo resultado»).
- [ ] **Step 5:** `page.tsx`: pasar las props; en la línea «Resuelta …» de una descartada, sumar «· avisada por WhatsApp» si `avisoDescarteEn`, si no «· sin aviso».
- [ ] **Step 6: Verificar corriendo** (base local, sesión admin, 360 px): solicitud con `bot_conversacion.updated_at = now()` → casilla y hora; con `now() - 25 h` → enlace `wa.me`; descartar con `CRM_MJ_URL` apuntando a un puerto cerrado → «No se pudo avisarle» + enlace; sin scroll horizontal. `npx tsc`, `npm run lint`, `npm test`.
- [ ] **Step 7:** Commit `feat(solicitudes): avisar al descartar en la ficha`.

### Task 7: Producción

- [ ] Aplicar la migración en producción (`node --env-file=.env.local <runner pg-query> -f …`), verificar la columna.
- [ ] `CRM_MJ_URL=https://crm.modjourney.cl` en Dokploy del Cancionero (lo carga el dueño).
- [ ] Push del Cancionero a `main` (con aprobación) → autodeploy.
- [ ] Prueba real: QR `SANJOSE` desde el teléfono del dueño → descartar con aviso → llega el WhatsApp.
