# QR → bot de WhatsApp → solicitudes · plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un QR abra WhatsApp (número de Mod Journey), un bot sin IA del Cancionero perfile a la persona, el dueño reciba un aviso y apruebe la solicitud creando un coro o sumándola como miembro.

**Architecture:** `crm-mj` reconoce `CANCIONERO-<ORIGEN>`, recuerda el teléfono 7 días y reenvía cada mensaje firmado (HMAC) a `POST /api/bot/whatsapp` del Cancionero; el Cancionero avanza un motor puro de guion, guarda conversación y solicitud, y devuelve los textos que `crm-mj` envía. El admin resuelve en `/admin/solicitudes` con las invitaciones por correo existentes.

**Tech Stack:** Cancionero: Next.js 16 · React 19 · Supabase · zod · vitest · lib `qrcode`. `crm-mj`: Next.js 16 · Supabase (esquema `leads_mj` vía `tabla()`) · vitest.

**Spec:** `docs/superpowers/specs/2026-12-20-qr-bot-solicitudes-design.md`

**Repos:** Cancionero = `/System/Volumes/Data/www/personal/open-chord/app` (tareas 1–7). `crm-mj` = `/System/Volumes/Data/www/cenitlab/apps/crm-mj` (código en `app/`, tareas 8–9). Tarea 10 = despliegue.

## Global Constraints

- Sin IA en el Cancionero (PRD §16): ni SDK de modelo ni claves.
- RLS activa en la misma migración que crea cada tabla, con casos en `supabase/seed/verificar-rls.ts`.
- Motores puros en `lib/motores/` con `*.test.ts` al lado; el «ahora» entra por parámetro.
- Cero valores derivados persistidos: `abandonada` y los conteos se calculan al leer.
- La clave secreta del Cancionero solo en el servidor; el endpoint del bot la usa **después** de validar la firma.
- El Cancionero **nunca** tiene `WHATSAPP_TOKEN`; solo `crm-mj` envía.
- UI en español, tuteo, lenguaje Escenario (`docs/DESIGN.md`); verificación a 360 px sin scroll horizontal.
- Ningún secreto se versiona (repo `app/` público): `CANCIONERO_BOT_SECRETO` solo en `.env*` y Dokploy.
- Teléfonos en E.164 sin `+`, tal como llegan de Meta.
- Código de origen: `^[A-Z0-9-]{2,30}$`; marca en el mensaje: `CANCIONERO-<ORIGEN>`.
- Desvío vigente 7 días desde el último mensaje; timeout del reenvío 5 s.
- Texto de error fijo en `crm-mj`: «Estamos con problemas, escríbenos en un rato 🙏».
- DDL en producción solo con autorización explícita del dueño nombrando la base.

## Review Focus

1. **Mensajes no de texto** (audio, imagen, sticker) en una conversación desviada: el bot responde «Por ahora solo leo texto 🙂» y repite la pregunta; nunca cae a Mod Journey. Test en Tarea 4 y Tarea 9.
2. **Dos mensajes del mismo teléfono en el mismo lote** de Meta: se procesan en orden y cada uno avanza un paso; el segundo no ve un estado viejo. Test en Tarea 4 (lectura de la conversación por mensaje, no por lote).
3. **Persona que vuelve a escanear el QR a mitad de conversación:** no se duplica la conversación; sigue desde el paso actual. Test en Tarea 1.
4. **Correo con mayúsculas/espacios** («Maria@Gmail.com »): se normaliza con `normalizarEmail` antes de guardar y de comparar «ya es miembro». Tests en Tareas 1 y 5.
5. **Origen inexistente o inactivo** (`CANCIONERO-XYZ` que no está en `origen_qr`): la conversación sigue, el origen se guarda tal cual y el paso «cómo llegaste» **sí** se pregunta. Test en Tarea 4.

---

### Task 1: Motor del guion del bot

**Files:**
- Create: `lib/bot/guion.ts`, `lib/motores/bot-perfil.ts`
- Test: `lib/motores/bot-perfil.test.ts`

**Interfaces:**
- Produces:
  - `type Campo = 'confirmar_nombre' | 'nombre' | 'rol' | 'coro_nombre' | 'parroquia' | 'ciudad' | 'integrantes' | 'email' | 'como_llego'`
  - `type Respuestas = Partial<Record<Campo, string>>`
  - `type EstadoBot = { paso: Campo | 'fin'; respuestas: Respuestas; reintentos: number }`
  - `estadoInicial(entrada: { nombrePerfil: string | null; origen: string | null }): EstadoBot`
  - `preguntaDe(estado: EstadoBot, ctx: { nombrePerfil: string | null; nombreDueno: string }): string`
  - `avanzar(estado: EstadoBot, texto: string, ctx: { nombrePerfil: string | null; origen: string | null; nombreDueno: string }): { estado: EstadoBot; responder: string[]; terminado: boolean }`
  - `GUION` en `lib/bot/guion.ts`: los textos y opciones del spec §3, literal.

- [ ] **Step 1: Escribir los tests** en `lib/motores/bot-perfil.test.ts`:
  - `recorrido completo con nombre de perfil y origen` → con `nombrePerfil: 'María'`, `origen: 'SANJOSE'`, respuestas `1, 2, San José, 0, Santiago, 2, maria@x.cl` → `terminado: true`, `respuestas.rol === 'instrumento'`, `parroquia === undefined`, `integrantes === '10-20'`, sin paso `como_llego`; el último `responder` contiene «¡Gracias, María!» y «Eduardo».
  - `sin origen pregunta cómo llegó` → el paso tras `email` es `como_llego`.
  - `rol 4 salta las preguntas del coro` → tras `4` el paso es `email`.
  - `acepta "2", "2)" y la etiqueta sin tildes` → `'2'`, `'2)'`, `'toco un instrumento'` dan el mismo valor.
  - `respuesta inválida repite con "Responde con el número 🙂"` y suma `reintentos`; al tercer inválido en un campo de opciones guarda el texto crudo con prefijo `revisar:`.
  - `el correo se pide hasta que sea válido` → cinco inválidos siguen en `email`, sin prefijo `revisar:`.
  - `correo se normaliza` → `' Maria@Gmail.com '` guarda `'maria@gmail.com'` (Review Focus 4).
  - `"0" solo vale en parroquia` → `0` en `ciudad` es inválido.
  - `reenviar el código a mitad no reinicia` → `avanzar` con texto que contiene `CANCIONERO-SANJOSE` en paso `ciudad` repite la pregunta de `ciudad` sin borrar respuestas (Review Focus 3).
  - `estado fin responde "Ya tenemos tu solicitud; te escribimos pronto"`.

- [ ] **Step 2: Correr y ver que fallan** — `npx vitest run lib/motores/bot-perfil.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3: Implementar** `lib/bot/guion.ts` (textos del spec §3) y `lib/motores/bot-perfil.ts`. Comparación de opciones con `normalizarTexto` existente de búsqueda si está en `lib/motores/` (sin tildes, minúsculas); correo con `z.string().email()` y `normalizarEmail` de `lib/motores/invitacion.ts`.
- [ ] **Step 4: Correr** — PASS.
- [ ] **Step 5: Commit** — `feat(bot): motor puro del guion de perfil`.

### Task 2: Enlace de WhatsApp y firma (motores puros)

**Files:**
- Create: `lib/motores/bot-enlace.ts`, `lib/bot/firma.ts`
- Test: `lib/motores/bot-enlace.test.ts`, `lib/bot/firma.test.ts`

**Interfaces:**
- Produces:
  - `codigoValido(codigo: string): boolean` (regex de Global Constraints)
  - `extraerOrigen(texto: string): string | null` — primer `CANCIONERO-<ORIGEN>` en el texto, en mayúsculas.
  - `enlaceWhatsApp(numero: string, origen: string): string` — `https://wa.me/<solo dígitos>?text=<encodeURIComponent("Hola, quiero conocer el Cancionero 🎶 (código CANCIONERO-<ORIGEN>)")>`
  - `firmar(cuerpo: string, secreto: string): string` (hex HMAC-SHA256) y `firmaValida(cuerpo: string, firma: string | null, secreto: string | undefined): boolean` (comparación en tiempo constante; `false` si falta algo).

- [ ] **Step 1: Tests** — `extraerOrigen('hola (código cancionero-sanjose)') === 'SANJOSE'`; `extraerOrigen('hola') === null`; `codigoValido('A')===false`, `codigoValido('JORNADA-ENE')===true`; `enlaceWhatsApp('+56 9 1234 5678','SANJOSE')` empieza con `https://wa.me/56912345678?text=` y decodificado contiene `CANCIONERO-SANJOSE`; `firmaValida(c, firmar(c,'s'), 's') === true`, con otro secreto `false`, con `null` `false`, con secreto `undefined` `false`.
- [ ] **Step 2: Correr** — FAIL.
- [ ] **Step 3: Implementar** con `node:crypto` (`createHmac`, `timingSafeEqual`).
- [ ] **Step 4: Correr** — PASS.
- [ ] **Step 5: Commit** — `feat(bot): enlace de WhatsApp y firma HMAC`.

### Task 3: Migración de datos y RLS

**Files:**
- Create: `supabase/migrations/20261221000000_solicitudes_bot.sql`
- Modify: `supabase/seed/verificar-rls.ts` (casos nuevos)

**Interfaces:**
- Produces (esquema `public`): tablas `origen_qr`, `bot_conversacion`, `bot_mensaje_procesado`, `solicitud` con las columnas del spec §4. Además:
  - `bot_conversacion`: `estado text check (estado in ('en_curso','terminada'))` (sin `abandonada`), `paso text not null`, `respuestas jsonb not null default '{}'`, `reintentos int not null default 0`, `nombre_perfil text`, índice parcial único `(telefono) where estado = 'en_curso'`.
  - `solicitud.estado` check `('pendiente','aprobada_coro_nuevo','aprobada_miembro','descartada')`, default `'pendiente'`; `coro_id` FK a `coros` `on delete set null`; `invitacion_id` FK `on delete set null`.
  - `origen_qr.codigo` unique + check del regex.
- Policies: las cuatro tablas `for all using (public.es_admin()) with check (public.es_admin())`.
- **Ampliar `invitacion_insert`** (drop + create): agrega la rama `(rol_local = 'miembro' and public.es_admin())` manteniendo `creada_por = auth.uid()` y las ramas existentes. Comentario: decisión del dueño 2026-12-20 (aprobar solicitudes como miembro).

- [ ] **Step 1: Agregar casos a `verificar-rls.ts`**: director y músico **no** leen ni insertan en `origen_qr`, `bot_conversacion`, `bot_mensaje_procesado`, `solicitud`; admin sí lee e inserta en las cuatro; admin **sí** inserta una invitación `rol_local='miembro'` en un coro donde no es director (se borra al final); director sigue sin poder insertar `rol_local='director'`.
- [ ] **Step 2: Correr contra la base local sin la migración** — `npm run verificar:rls` (con `.env.development.local`) → los casos nuevos fallan.
- [ ] **Step 3: Escribir la migración**, aplicarla en local (`supabase migration up` o `psql` en `supabase_db_cantoral`).
- [ ] **Step 4: Correr** — `npm run verificar:rls` → todo en verde.
- [ ] **Step 5: Commit** — `feat(db): solicitudes del bot con RLS de admin y admin invita miembros`.

### Task 4: Endpoint `POST /api/bot/whatsapp`

**Files:**
- Create: `app/api/bot/whatsapp/route.ts`, `lib/bot/procesar.ts`
- Create: `scripts/simular-bot.mjs` (firma y manda una conversación a `localhost:3002`)
- Modify: `proxy.ts` solo si hace falta excluir la ruta del refresco de sesión.

**Interfaces:**
- Consumes: Tarea 1 (`estadoInicial`, `avanzar`), Tarea 2 (`firmaValida`, `extraerOrigen`), Tarea 3 (tablas), `createAdminClient()`.
- Contrato de entrada (zod): `{ telefono: string, nombrePerfil: string | null, texto: string | null, tipo: string, idExterno: string, ocurridoEn: string | null }`, cabecera `x-cancionero-firma`.
- Contrato de salida: `{ responder: string[], avisarDueno?: { nombre: string, rol: string, coro: string, ciudad: string, origen: string, enlace: string }, terminado?: boolean }`.
- `procesarMensaje(db: SupabaseClient, m: Entrada, ctx: { ahora: Date, nombreDueno: string, siteUrl: string }): Promise<Salida>` en `lib/bot/procesar.ts`.

- [ ] **Step 1: Escribir `scripts/simular-bot.mjs`** que, con `CANCIONERO_BOT_SECRETO` y un teléfono de prueba, envía la secuencia del recorrido completo de la Tarea 1 y muestra cada respuesta; flag `--repetir` reenvía el mismo `idExterno`; flag `--firma-mala`.
- [ ] **Step 2: Implementar** la ruta (`runtime = 'nodejs'`): cuerpo crudo → `firmaValida` (401 si no) → zod (400) → `procesarMensaje`. En `procesarMensaje`:
  1. `insert` en `bot_mensaje_procesado`; si choca la pk → `{ responder: [] }`.
  2. `tipo !== 'text'` o texto vacío → `["Por ahora solo leo texto 🙂", <pregunta actual>]` (Review Focus 1).
  3. Leer la conversación `en_curso` del teléfono **en esta llamada** (Review Focus 2); si no hay y la última `terminada` tiene solicitud no descartada → «Ya tenemos tu solicitud…»; si no hay → crear con `estadoInicial` (origen de `extraerOrigen`; si el código no existe o está inactivo en `origen_qr`, guardar el origen pero con `origen: null` para el motor → pregunta cómo llegó; Review Focus 5).
  4. `avanzar`, guardar estado; si `terminado`: `estado='terminada'`, insertar `solicitud` con los campos mapeados, y devolver `avisarDueno` con `enlace = <SITE_URL>/admin/solicitudes/<id>`.
  - `nombreDueno` sale de la env `CANCIONERO_NOMBRE_DUENO` (default `'Eduardo'`).
- [ ] **Step 3: Verificar corriendo** — dev en `:3002` con `CANCIONERO_BOT_SECRETO` en `.env.development.local`; `node scripts/simular-bot.mjs` → recorrido completo, termina con «¡Gracias…» y una fila en `solicitud`; `--repetir` → respuesta vacía; `--firma-mala` → 401; mandar `tipo: 'audio'` → «Por ahora solo leo texto»; origen `CANCIONERO-NOEXISTE` → pregunta cómo llegó.
- [ ] **Step 4: Commit** — `feat(bot): endpoint del bot de WhatsApp`.

### Task 5: Aprobar, sumar o descartar (acciones)

**Files:**
- Create: `lib/motores/solicitud.ts` + `lib/motores/solicitud.test.ts`, `app/admin/solicitudes/acciones.ts`, `lib/datos/solicitudes.ts`
- Modify: `lib/permisos.ts` (+ test), `app/invitaciones/acciones.ts` (extraer helper), `app/coro/acciones.ts` (reutilizar la creación de coro)

**Interfaces:**
- Consumes: Tarea 3; `crearCoro` lógica; `normalizarEmail`, `vencimientoDesde`, `tokenCrudo`, `hashToken`, `enviarLink`.
- Produces:
  - Capacidad `resolver_solicitud` (admin `true`, resto `false`).
  - `crearInvitacion(supabase, { email, coroId, rolLocal, creadaPor }): Promise<{ ok: true; invitacionId: string } | { ok: false; error: string }>` exportada de `app/invitaciones/acciones.ts` (interna, sin `'use server'` en el helper: moverla a `lib/invitacion/crear.ts`), usada por `invitarDirector`, `invitarMiembro` y las acciones nuevas.
  - `decidirSumar(entrada: { email: string; miembrosDelCoro: string[] }): { ok: true } | { ok: false; error: 'Ya es miembro de ese coro' }` (compara normalizado).
  - Server actions: `crearCoroDesdeSolicitud({ solicitudId, nombre, parroquia })`, `sumarComoMiembro({ solicitudId, coroId })`, `descartarSolicitud({ solicitudId, nota })` → `Resultado`.
  - Datos: `solicitudes(estado: 'pendientes' | 'resueltas')`, `solicitud(id)`, `contarPendientes()`, `origenes()`.

- [ ] **Step 1: Tests** — `permisos.test.ts`: `resolver_solicitud` true solo para admin. `solicitud.test.ts`: `decidirSumar` con `'Maria@X.cl'` y miembros `['maria@x.cl']` → error; con otro → ok.
- [ ] **Step 2: Correr** — FAIL.
- [ ] **Step 3: Implementar**. Cada acción: `obtenerSesion()` → `puede(..., 'resolver_solicitud')` → zod → solo si `estado = 'pendiente'` → crear coro / invitación con `crearInvitacion` → actualizar `solicitud` (`estado`, `resuelta_por`, `resuelta_en`, `coro_id`, `invitacion_id`, `nota`) → `revalidatePath('/admin/solicitudes')`. `sumarComoMiembro` lee los emails con acceso al coro (vía `perfiles` + `coro_acceso`, sesión del admin) para `decidirSumar`.
- [ ] **Step 4: Correr** — tests PASS; `npx tsc --noEmit`; `npm run lint`.
- [ ] **Step 5: Commit** — `feat(solicitudes): aprobar creando coro, sumar como miembro o descartar`.

### Task 6: Bandeja y detalle de solicitudes

**Files:**
- Create: `app/admin/solicitudes/page.tsx`, `app/admin/solicitudes/[id]/page.tsx`, `app/admin/solicitudes/[id]/acciones-solicitud.tsx`
- Modify: `app/admin/perfiles/page.tsx` (enlace «Solicitudes · N»), `app/mas/page.tsx` (entrada para admin con N pendientes)

**Interfaces:**
- Consumes: Tarea 5 (datos y acciones).

- [ ] **Step 1: Implementar** la bandeja (`?vista=pendientes|resueltas`, pendientes primero, fila: nombre, rol, coro declarado, ciudad, integrantes, origen, «hace N min» con `lib/motores/fecha.ts`) y el detalle con las tres acciones del spec §5 (selector de coro con el coro activo por defecto; formulario de coro precargado). Portón: `puede(sujeto, 'resolver_solicitud')`, si no → «No tienes acceso».
- [ ] **Step 2: Verificar con Playwright a 360 px** (base local, solicitud creada con `simular-bot.mjs`): admin ve la bandeja con la solicitud; «Sumar como miembro» a San José crea una invitación y la solicitud pasa a Resueltas; repetir con un correo ya miembro muestra «Ya es miembro de ese coro»; «Crear coro nuevo» crea el coro e invitación de director; «Descartar» con nota; director recibe «No tienes acceso»; sin scroll horizontal ni errores de consola.
- [ ] **Step 3: Commit** — `feat(solicitudes): bandeja y detalle para el admin`.

### Task 7: Orígenes y QR descargable

**Files:**
- Create: `app/admin/solicitudes/origenes/page.tsx`, `app/admin/solicitudes/origenes/acciones.ts`, `app/admin/solicitudes/origenes/qr/[codigo]/route.ts`
- Modify: `package.json` (`qrcode`, `@types/qrcode`)

**Interfaces:**
- Consumes: Tarea 2 (`codigoValido`, `enlaceWhatsApp`), Tarea 3 (`origen_qr`), env `WHATSAPP_NUMERO_BOT` (número de MJ, servidor).
- Produces: acciones `crearOrigen({ codigo, nombre })`, `alternarOrigen({ id, activo })`; ruta GET que devuelve `image/png` (`QRCode.toBuffer(enlace, { width: 1024, margin: 2 })`) con `Content-Disposition: attachment; filename="qr-<codigo>.png"`, solo admin.

- [ ] **Step 1: Instalar** `npm install qrcode @types/qrcode`.
- [ ] **Step 2: Implementar** lista, alta (código en mayúsculas, validado), activar/desactivar, «Descargar QR» y «Copiar enlace». Sin `WHATSAPP_NUMERO_BOT` → aviso «Falta configurar el número del bot».
- [ ] **Step 3: Verificar corriendo** — crear `SANJOSE`, la descarga responde 200 `image/png` de más de 1 KB y, decodificado con `jsqr` en un script de verificación (sin agregarlo a `package.json`), da el enlace esperado; copiar enlace contiene `CANCIONERO-SANJOSE`; director → 403.
- [ ] **Step 4: Gate del Cancionero** — `npm test`, `npm run lint`, `npm run build`, `npm run verificar:rls` en verde.
- [ ] **Step 5: Commit** — `feat(solicitudes): orígenes y QR descargable`.

### Task 8: Motor del desvío en `crm-mj`

**Files (repo `crm-mj/app`):**
- Create: `src/lib/motores/desvio-cancionero.ts` + `.test.ts`

**Interfaces:**
- Produces:
  - `marcaCancionero(texto: string | null): string | null` — mismo criterio que `extraerOrigen` del Cancionero.
  - `decidirDesvio(entrada: { activo: boolean; texto: string | null; desvio: { venceEn: string } | null; ahora: Date }): 'cancionero' | 'mj'` — `mj` si `!activo`; `cancionero` si hay marca o desvío con `venceEn > ahora`; si no `mj`.
  - `vencimientoDesvio(ahora: Date): string` — `ahora + 7 días` ISO.

- [ ] **Step 1: Tests** — interruptor apagado con marca → `mj`; marca → `cancionero`; desvío vigente sin marca → `cancionero`; vencido → `mj`; `vencimientoDesvio` suma exactamente 7 días.
- [ ] **Step 2: Correr** (`cd app && npx vitest run src/lib/motores/desvio-cancionero.test.ts`) — FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Correr** — PASS.
- [ ] **Step 5: Commit** (rama `desvio-cancionero` en `crm-mj`) — `feat(whatsapp): motor del desvío al Cancionero`.

### Task 9: Desvío en el webhook de `crm-mj`

**Files (repo `crm-mj`):**
- Create: `supabase/migrations/66-desvio-cancionero.sql`, `app/src/lib/whatsapp/cancionero.ts`
- Modify: `app/src/app/api/whatsapp/route.ts` (al inicio del `for (const m of mensajes)`, antes del filtro del equipo), `app/src/app/api/whatsapp/route.test.ts`

**Interfaces:**
- Consumes: Tarea 8; `enviarWhatsApp`, `enviarPlantilla`; contrato de la Tarea 4.
- Produces:
  - Tabla `desvio_cancionero` en el esquema del CRM (`telefono text primary key, origen text, vence_en timestamptz not null, created_at`), RLS activa **sin políticas** (solo la clave de servicio).
  - `reenviarAlCancionero(m: { telefono, nombre, texto, tipo, idExterno, ocurridoEn }): Promise<Salida | null>` — `fetch` a `CANCIONERO_URL + '/api/bot/whatsapp'`, firma con `CANCIONERO_BOT_SECRETO`, `AbortSignal.timeout(5000)`; `null` ante cualquier fallo (nunca lanza).
  - `atenderDesviado(supabase, m)`: upsert del desvío con `vencimientoDesvio`, `reenviarAlCancionero`; `null` → `enviarWhatsApp(m.telefono, TEXTO_ERROR)`; si no, envía cada `responder`; con `avisarDueno` → `enviarPlantilla(CANCIONERO_TELEFONO_DUENO, CANCIONERO_PLANTILLA ?? 'cancionero_solicitud', 'es', [nombre, rol, coro, ciudad, origen, enlace])`; con `terminado` → `vence_en = now()`.
- Env nuevas en `crm-mj`: `CANCIONERO_DESVIO_ACTIVO`, `CANCIONERO_URL`, `CANCIONERO_BOT_SECRETO`, `CANCIONERO_TELEFONO_DUENO`, `CANCIONERO_PLANTILLA`.

- [ ] **Step 1: Tests en `route.test.ts`** (mismo estilo de mocks): con `CANCIONERO_DESVIO_ACTIVO=1` y texto con marca → `fetch` al Cancionero llamado, `enviar` llamado con su respuesta, **no** se inserta lead ni se llama a `responderComoBot`; teléfono del equipo con marca → se desvía igual; Cancionero responde 500 → se envía el texto de error y no se llama al bot de MJ; `avisarDueno` → `plantilla` llamada con los 6 parámetros; interruptor apagado → flujo MJ idéntico (snapshot de regresión existente sin cambios); mensaje de audio desviado → se reenvía con `tipo: 'audio'` (Review Focus 1).
- [ ] **Step 2: Correr** — FAIL.
- [ ] **Step 3: Implementar** migración, `cancionero.ts` y el bloque en `route.ts` (lectura del desvío del teléfono por mensaje; `continue` tras atender).
- [ ] **Step 4: Correr toda la suite de `crm-mj`** (`npm test`, `npx tsc --noEmit -p .`, `npm run lint`) — verde, snapshot de regresión intacto.
- [ ] **Step 5: Commit** — `feat(whatsapp): desvío de conversaciones al Cancionero detrás de interruptor`.

### Task 10: Despliegue y prueba de punta a punta

Requiere al dueño: autorizar el DDL en ambas bases de producción, tramitar la plantilla en Meta y escanear el QR.

- [ ] **Step 1: Cancionero** — con autorización, aplicar `20261221000000_solicitudes_bot.sql` en producción (`/pg/query`) y verificar tablas y políticas; en Dokploy (`cancionero`) agregar `CANCIONERO_BOT_SECRETO`, `WHATSAPP_NUMERO_BOT`, `CANCIONERO_NOMBRE_DUENO`; merge a `main` y push (auto-deploy); `curl` sin firma a `/api/bot/whatsapp` → 401.
- [ ] **Step 2: crm-mj** — con autorización, aplicar `66-desvio-cancionero.sql` (`bash supabase/ejecutar-sql.sh`); env nuevas con `CANCIONERO_DESVIO_ACTIVO` **sin definir**; desplegar; verificar que el bot de MJ responde igual que antes (mensaje de prueba desde un teléfono que no sea del equipo).
- [ ] **Step 3: Encender** — `CANCIONERO_DESVIO_ACTIVO=1`, redeploy; crear origen `SANJOSE` y descargar su QR; el dueño lo escanea y completa la conversación; verificar la solicitud en `/admin/solicitudes`, el aviso por WhatsApp (o su ausencia si la plantilla aún no está aprobada) y que no apareció ningún lead nuevo en `crm-mj`.
- [ ] **Step 4: Vuelta atrás documentada** — apagar `CANCIONERO_DESVIO_ACTIVO` y confirmar que el número vuelve a ser solo de MJ.
- [ ] **Step 5: Actualizar** `HANDOFF.md` y la memoria del proyecto.
