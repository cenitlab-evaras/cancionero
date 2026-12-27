# Cancioneros personales — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada persona arme cancioneros propios (título, cantos en orden con su tono y rótulo), los lea como una celebración, los guarde para leer sin señal y los comparta con su coro, con personas puntuales o con un enlace público que muestra solo el programa y las letras permitidas.

**Architecture:** Tablas nuevas `cancioneros`, `cancionero_cantos`, `cancionero_compartido` con RLS que siempre exige `puede_ver_coro`. Motores puros para la letra sin acordes, el programa público, el paquete sin conexión y la respuesta de la IA. Rutas nuevas bajo `app/cancioneros/` y la pública `app/c/[token]`, que lee por una función `security definer` sin abrir la RLS de `cantos` a anónimos.

**Tech Stack:** Next.js 16 (App Router), React 19, Supabase (Postgres + RLS), zod, vitest, Playwright para verificar UI.

**Spec:** `docs/superpowers/specs/2026-12-25-cancioneros-personales-design.md` (leerlo antes de empezar).

## Global Constraints

- Reglas del `CLAUDE.md`: RLS en la misma migración que crea la tabla, con casos en `supabase/seed/verificar-rls.ts`; motores puros en `lib/motores/` con su `.test.ts`; nada derivado persistido.
- UI en español, tuteando. 360 px sin scroll horizontal. Tokens de `docs/DESIGN.md`; el acento cálido solo para acordes.
- Repo público: el token del enlace es aleatorio (`crypto.randomBytes(16).toString('base64url')`, 22 caracteres), nunca un id ni datos personales.
- En el enlace público: **nunca** acordes, diagramas ni nombres de personas. Letra solo de cantos con `letra_publica = true` y no archivados; el resto dice exactamente «Letra disponible en la app».
- Las URL `/misas` no cambian; en la UI se habla de «celebraciones».
- Migraciones de producción se aplican a mano (ver memoria de producción) antes de subir el código.
- Verificación local: `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint app lib`, `npm run verificar:rls:local`; el servidor de pruebas en `127.0.0.1:3002` hay que reiniciarlo tras editar.

## Review Focus

1. **Alguien deja el coro** — el dueño o quien lo recibió por nombre deja de ver el cancionero; su enlace público deja de responder. (Tests en Task 1.)
2. **Canto archivado o borrado dentro de un cancionero** — el dueño lo ve con aviso «archivado»; el enlace público omite su letra; un canto borrado desaparece por la cascada sin romper el orden. (Tests en Task 2 y Task 1.)
3. **Token inventado, revocado o mal formado en `/c/[token]`** — responde la página «Este enlace ya no está disponible», sin error 500 ni pista de si existió. (Test en Task 1 para la función; verificación en Task 5.)
4. **Respuesta de la IA larga o rara** — el mensaje de error nunca sale cortado a media palabra; un título de cancionero vacío o de más de 80 letras no crea nada. (Tests en Task 2.)
5. **Cancionero vacío** — se puede guardar y compartir; la lectura y el paquete sin conexión no fallan con cero cantos (muestran «Este cancionero todavía no tiene cantos»). (Tests en Task 2.)

---

### Task 1: Base de datos, RLS y permisos

**Files:**
- Create: `supabase/migrations/20261226000000_cancioneros.sql`
- Modify: `supabase/seed/verificar-rls.ts` (acto nuevo al final, «Acto: cancioneros personales»)
- Modify: `lib/permisos.ts`, `lib/permisos.test.ts`

**Interfaces:**
- Produces (SQL):
  - `cancioneros (id uuid pk default gen_random_uuid(), perfil_id uuid not null default auth.uid() references perfiles(id) on delete cascade, coro_id uuid not null references coros(id) on delete cascade, titulo text not null check (char_length(titulo) between 1 and 80), compartido_coro boolean not null default false, token_publico text unique check (token_publico ~ '^[A-Za-z0-9_-]{22,}$'), created_at, updated_at)`; `unique (id, coro_id)`.
  - `cancionero_cantos (id uuid pk, cancionero_id uuid not null, coro_id uuid not null, canto_id uuid not null, orden int not null, transposicion smallint null, rotulo text null check (char_length(rotulo) <= 40))`, foránea `(cancionero_id, coro_id) → cancioneros(id, coro_id) on delete cascade`, foránea `(canto_id, coro_id) → cantos(id, coro_id) on delete cascade`, `unique (cancionero_id, orden) deferrable initially deferred`.
  - `cancionero_compartido (cancionero_id uuid references cancioneros on delete cascade, perfil_id uuid references perfiles on delete cascade, primary key (cancionero_id, perfil_id))`.
  - `cantos.letra_publica boolean not null default false`.
  - Helper `public.puede_leer_cancionero(p uuid) returns boolean` (security definer, stable): dueño, o `compartido_coro`, o fila en `cancionero_compartido` para `auth.uid()` — y en los tres casos `puede_ver_coro(coro_id)`.
  - `public.dejar_de_compartir_cancionero(p uuid) returns void` (security definer): exige `es_director_de(coro_id)`; pone `compartido_coro = false`.
  - `public.cancionero_publico(p_token text) returns json` (security definer, `grant execute to anon, authenticated`): devuelve `{titulo, cantos: [{titulo, rotulo, letra_publica, archivado, letra}]}` en orden, con `letra` = el cifrado **ya sin acordes ni líneas de directiva, calculado en SQL** (la función es invocable por anónimos: la garantía «nunca acordes» vive aquí) y solo si `letra_publica and estado <> 'archivado'` (si no, `null`); devuelve `null` si el token no existe o si el dueño ya no `puede_ver_coro` (comprobar con `coro_acceso` del `perfil_id`, no con `auth.uid()`). Nunca devuelve ids ni nombres de personas.
- Produces (TS): capacidades `armar_cancionero` (`'solo_vinculado'` para admin y usuario, `false` para externo), `moderar_cancionero` y `marcar_letra_publica` (`'solo_director'`; admin según la convención del archivo).

Políticas: `cancioneros` select `puede_leer_cancionero(id)`; insert/update/delete `perfil_id = auth.uid() and puede_ver_coro(coro_id)`. `cancionero_cantos` select `puede_leer_cancionero(cancionero_id)`; escritura solo si el cancionero es del `auth.uid()`. `cancionero_compartido` select para el dueño y para el propio `perfil_id`; escritura solo el dueño, y el `perfil_id` destino debe tener acceso al mismo coro.

- [ ] **Step 1: Escribir los casos del verificador** (con `director`, `musico`, `ajeno` y un cliente anónimo):
  - musico crea un cancionero en su coro → ok; con `coro_id` ajeno → rechazado.
  - musico agrega un canto de su coro → ok; un canto de otro coro → rechazado.
  - ajeno no ve el cancionero (0 filas) ni sus cantos.
  - director no lo ve mientras no está compartido; lo ve con `compartido_coro = true`.
  - director no puede `update` el título (0 filas); `rpc('dejar_de_compartir_cancionero')` sí lo deja en `false`; musico llamando la misma rpc → error.
  - musico comparte por nombre con director → director lo ve; compartir con `ajeno` (otro coro) → rechazado.
  - anónimo: `rpc('cancionero_publico', token)` con token activo devuelve título y cantos; un canto con `letra_publica = false` viene con `letra: null`; token inventado → `null`; anónimo `select` directo a `cancioneros` → 0 filas.
  - musico no puede `update cantos set letra_publica` (0 filas); director sí.
  - Se quita el acceso de musico al coro (borrar su `coro_acceso` dentro de la prueba y restaurarlo al final): musico deja de ver su propio cancionero y `cancionero_publico` devuelve `null`.
- [ ] **Step 2: Correr `npm run verificar:rls:local`** → FALLA (las tablas no existen).
- [ ] **Step 3: Escribir la migración** con lo de Interfaces y aplicarla: `docker exec -i supabase_db_cantoral psql -U postgres -v ON_ERROR_STOP=1 < supabase/migrations/20261226000000_cancioneros.sql`.
- [ ] **Step 4: Correr el verificador** → todo verde (los 233 de antes más los nuevos).
- [ ] **Step 5: Tests de permisos** en `lib/permisos.test.ts`: miembro vinculado `puede(…, 'armar_cancionero') === true`, externo `false`; miembro `moderar_cancionero === false`, director `true`; igual para `marcar_letra_publica`. Correr `npx vitest run lib/permisos.test.ts` → falla; agregar las capacidades a `lib/permisos.ts` → pasa.
- [ ] **Step 6: Commit** `git commit -m "Cancioneros personales: tablas, RLS y permisos"`.

### Task 2: Motores puros

**Files:**
- Create: `lib/motores/letra.ts`, `lib/motores/letra.test.ts`
- Create: `lib/motores/cancionero.ts`, `lib/motores/cancionero.test.ts`
- Modify: `lib/motores/widget-receta.ts`, `lib/motores/widget-receta.test.ts`

**Interfaces:**
- Produces:
  - `soloLetra(chordpro: string): string` — quita `[acordes]`, elimina las líneas que son solo directivas `{…}`, junta espacios dobles, conserva una línea en blanco entre estrofas y recorta los extremos.
  - `type FilaPublica = { titulo: string; rotulo: string | null; letraPublica: boolean; archivado: boolean; letra: string | null }` (la `letra` ya viene sin acordes desde la rpc)
  - `programaPublico(filas: FilaPublica[]): { titulo: string; rotulo: string | null; letra: string | null }[]` — `letra = soloLetra(letra)` (idempotente, defensa extra) solo si `letraPublica && !archivado && letra`; si no, `null`.
  - `TITULO_MAX = 80`, `ROTULO_MAX = 40`.
  - `type CancioneroSinConexion = { version: 1; cancioneroId: string; titulo: string; guardadoEn: string; cantos: { filaId: string; titulo: string; rotulo: string | null; tono: string | null; cifrado: string }[] }` (cifrado ya transpuesto).
  - `armarCancioneroSinConexion(args: { cancioneroId: string; titulo: string; ahora: string; cantos: { filaId: string; titulo: string; rotulo: string | null; cifrado: string; tonalidadOriginal: string | null; transposicion: number }[] }): CancioneroSinConexion` — usa `transponer` y `transponerAcorde` como `armarMisaSinConexion`.
  - `TOPE_CANCIONEROS_GUARDADOS = 5`, `CLAVE_CANCIONEROS_SIN_CONEXION = 'cantoral:cancioneros-sin-conexion'`.
  - `cancionerosVigentes(lista: readonly CancioneroSinConexion[]): CancioneroSinConexion[]` — uno por `cancioneroId` (el más reciente), los 5 más recientes por `guardadoEn`.
  - `leerCancionerosGuardados(texto: string | null): CancioneroSinConexion[]` — descarta lo que no tiene la forma.
  - En `widget-receta.ts`: `pedidoDeCancionero(crudo: unknown): string | null` — si el JSON es `{"cancionero": string}` con título recortado de 1 a 80 letras, lo devuelve; si no, `null`. `recortarMotivo(texto: string, max = 200): string` — si cabe, igual; si no, corta en la última palabra entera antes de `max - 1` y agrega «…». `validarReceta` usa `recortarMotivo` en vez de `slice(0, 200)`.

- [ ] **Step 1: Tests de `soloLetra`**:
  - `soloLetra('{title: Abre}\n[E]Abre tu [F#m]jardín,\n\n[A]ven') === 'Abre tu jardín,\n\nven'`
  - Tres líneas en blanco seguidas quedan en una: `soloLetra('a\n\n\n\nb') === 'a\n\nb'`.
  - Una línea que solo tenía acordes desaparece: `soloLetra('[C] [G]\nhola') === 'hola'`.
- [ ] **Step 2: Tests de `programaPublico`**: con tres filas (pública, no pública, pública archivada), solo la primera trae `letra`; las otras `letra: null`; se conserva el orden y el `rotulo`. Lista vacía → `[]`.
- [ ] **Step 3: Tests del paquete sin conexión**: `armarCancioneroSinConexion` con transposición 2 sobre `[C]hola` deja `[D]hola` y `tono: 'D'` cuando la original es `C`; con cero cantos devuelve `cantos: []`. `cancionerosVigentes` con 7 paquetes de 6 ids distintos (uno repetido más nuevo) devuelve 5, sin duplicados, el repetido en su versión nueva. `leerCancionerosGuardados('no es json') === []` y descarta un objeto sin `cancioneroId`.
- [ ] **Step 4: Tests de la IA**: `pedidoDeCancionero({ cancionero: '  Misa de mi abuelita ' }) === 'Misa de mi abuelita'`; `pedidoDeCancionero({ cancionero: '' }) === null`; con 81 letras → `null`; `pedidoDeCancionero({ fuente: 'cantos' }) === null`. `recortarMotivo('a'.repeat(10)) === 'a'.repeat(10)`; un texto de 250 letras con espacios termina en `…`, mide ≤ 200 y no corta una palabra.
- [ ] **Step 5: Correr `npx vitest run lib/motores/letra.test.ts lib/motores/cancionero.test.ts lib/motores/widget-receta.test.ts`** → FALLA.
- [ ] **Step 6: Implementar** las funciones de Interfaces.
- [ ] **Step 7: Correr los mismos tests** → PASAN; `npx vitest run` completo en verde.
- [ ] **Step 8: Commit** `git commit -m "Motores: letra sin acordes, programa público, cancionero sin conexión, pedido de la IA"`.

### Task 3: Datos y acciones

**Files:**
- Create: `lib/datos/cancioneros.ts`
- Create: `app/cancioneros/acciones.ts`
- Modify: `app/repertorio/[cantoId]/editar/` (la acción que guarda la ficha, o una nueva `marcarLetraPublica` en `app/repertorio/acciones.ts`)

**Interfaces:**
- Consumes: tablas y rpc de Task 1; `TITULO_MAX`, `ROTULO_MAX` de Task 2; `reordenar` de `lib/motores/misa.ts`; `mover` de `lib/motores/orden-widgets.ts`.
- Produces (`lib/datos/cancioneros.ts`, cliente de servidor con sesión):
  - `type CancioneroResumen = { id: string; titulo: string; cantidad: number; compartidoCoro: boolean; enlaceActivo: boolean; esMio: boolean }`
  - `cancionerosParaMi(usuarioId: string, coroId: string): Promise<{ mios: CancioneroResumen[]; delCoro: CancioneroResumen[]; conmigo: CancioneroResumen[] }>` — `delCoro` = compartidos con el coro que no son míos; `conmigo` = compartidos por nombre.
  - `type FilaDeCancionero = { id: string; cantoId: string; titulo: string; orden: number; transposicion: number | null; rotulo: string | null; archivado: boolean; tonalidadOriginal: string | null }`
  - `obtenerCancionero(id: string): Promise<{ id: string; titulo: string; perfilId: string; coroId: string; compartidoCoro: boolean; tokenPublico: string | null; cantos: FilaDeCancionero[]; compartidoCon: { perfilId: string; nombre: string | null }[] } | null>`
  - `miembrosParaCompartir(coroId: string, excepto: string): Promise<{ perfilId: string; nombre: string | null }[]>`
- Produces (`app/cancioneros/acciones.ts`, todas `'use server'`, devuelven `{ ok: true } | { ok: false; error: string }` salvo indicación, exigen `armar_cancionero` y revalidan `/cancioneros`):
  - `crearCancionero(raw: { titulo: string }): Promise<Resultado>` — inserta con el coro activo y `redirect('/cancioneros/<id>/editar')`.
  - `renombrarCancionero(raw: { id; titulo })`, `borrarCancionero(raw: { id })` (redirige a `/cancioneros`).
  - `agregarAlCancionero(raw: { id; cantoId })` — al final (`orden = max + 1`).
  - `quitarDelCancionero(raw: { id; filaId })`, `moverEnCancionero(raw: { id; filaId; delta: -1 | 1 })` (con `mover` + `reordenar`, renumerando todo en una pasada como `agregarCanto` de misas), `fijarTonoEnCancionero(raw: { id; filaId; transposicion: number | null })`, `ponerRotulo(raw: { id; filaId; rotulo: string })` (vacío → null).
  - `compartirConCoro(raw: { id; compartido: boolean })`, `compartirConPersona(raw: { id; perfilId; compartido: boolean })`.
  - `activarEnlace(raw: { id }): Promise<{ ok: true; token: string } | { ok: false; error: string }>` (token con `crypto.randomBytes(16).toString('base64url')`), `revocarEnlace(raw: { id })`.
  - `dejarDeCompartir(raw: { id })` — exige `moderar_cancionero`; llama la rpc.
  - `marcarLetraPublica(raw: { cantoId; publica: boolean })` — exige `marcar_letra_publica`.
  - Cada acción valida con zod; cero filas sin error → «No tienes acceso a este cancionero.».

- [ ] **Step 1: Implementar `lib/datos/cancioneros.ts`** con las firmas de Interfaces.
- [ ] **Step 2: Implementar `app/cancioneros/acciones.ts`** y `marcarLetraPublica`.
- [ ] **Step 3: Verificar** `npx tsc --noEmit -p .` y `npx eslint app lib` → sin errores. (Las acciones no llevan unit tests: se verifican en Task 4 corriendo la app; la seguridad ya la probó Task 1.)
- [ ] **Step 4: Commit** `git commit -m "Cancioneros: datos y acciones"`.

### Task 4: Pantallas del dueño y de quien lo recibe

**Files:**
- Create: `app/cancioneros/page.tsx` (tres secciones: «Mis cancioneros», «Compartidos conmigo», «Cancioneros del coro»; botón «Nuevo cancionero» con campo de título)
- Create: `app/cancioneros/[id]/page.tsx` (programa: título, cantos con rótulo y tono; si es mío: panel «Compartir» con interruptor del coro, lista de miembros con casilla, enlace público con Copiar/Revocar; si soy director y está compartido con el coro y no es mío: botón «Dejar de compartir con el coro»)
- Create: `app/cancioneros/[id]/editar/page.tsx` y `armador.tsx` (buscar en el repertorio y agregar; subir/bajar; tono −/+ con «sin fijar»; rótulo; Deshacer no hace falta)
- Create: `app/cancioneros/[id]/[filaId]/page.tsx` (lectura de un canto del cancionero: reusar la composición de `app/misas/[id]/[filaId]/page.tsx` — `Cifrado`, `BarraLecturaEscenario`, `Controles`, `CartaAcorde`, siguiente/anterior por `orden`, tono fijado por la fila; sin lecturas, sin «Terminar la celebración»)
- Create: `app/cancioneros/agregar-a-cancionero.tsx` (botón en la lectura del canto, junto al corazón: abre una hoja con mis cancioneros y «Nuevo cancionero»)
- Modify: `app/repertorio/[cantoId]/page.tsx` (montar `agregar-a-cancionero.tsx` si `puede(…, 'armar_cancionero')`)
- Modify: `app/mi-perfil/page.tsx` (`<FilaEnlace href="/cancioneros" … texto="Mis cancioneros" />`)
- Modify: ficha de edición del canto (`app/repertorio/[cantoId]/editar/`): interruptor «Letra pública (se puede ver en enlaces compartidos)» solo con `marcar_letra_publica`

**Interfaces:**
- Consumes: todo lo de Task 3.

- [ ] **Step 1: Construir las pantallas** de la lista de Files. Un canto archivado se muestra con «archivado» en el programa y en el armador. Cancionero vacío: «Este cancionero todavía no tiene cantos.».
- [ ] **Step 2: Verificar con Playwright a 360 px** (script `app/.tmp-cancioneros.mjs`, borrarlo al final; reiniciar `next dev` antes): musico crea «Misa de mi abuelita», agrega 3 cantos desde el armador y 1 desde la lectura de un canto, sube uno, fija un tono, pone el rótulo «Despedida», lo abre y pasa de canto con «Siguiente»; lo comparte con el coro y por nombre con director; director lo ve en «Cancioneros del coro» y en «Compartidos conmigo», lo saca del coro con «Dejar de compartir con el coro»; `document.documentElement.scrollWidth === 360` en cada pantalla; 0 errores de consola.
- [ ] **Step 3: Commit** `git commit -m "Cancioneros: pantallas, lectura y agregar desde el canto"`.

### Task 5: Enlace público

**Files:**
- Create: `app/c/[token]/page.tsx`
- Create: `lib/datos/cancionero-publico.ts` — `cancioneroPublico(token: string): Promise<{ titulo: string; programa: ReturnType<typeof programaPublico> } | null>` (llama la rpc con el cliente de servidor; valida el token con `/^[A-Za-z0-9_-]{22,}$/` antes de llamar)

**Interfaces:**
- Consumes: rpc `cancionero_publico` (Task 1); `programaPublico` (Task 2).

- [ ] **Step 1: Construir la página**: sin cabecera de la app ni barra de abajo; título del cancionero, y por canto su rótulo, su título y la letra (o «Letra disponible en la app»); pie «Hecho con CantaCenit» con `NOMBRE_APP`. `metadata` con `robots: { index: false }`. Token inválido o `null` → página «Este enlace ya no está disponible.» con estado 404 (`notFound()` con un `not-found.tsx` propio de la ruta).
- [ ] **Step 2: Verificar** sin sesión (contexto nuevo de Playwright): el enlace activo muestra letra solo en el canto marcado «letra pública»; en el HTML no aparece ningún `[` de acorde ni un nombre de persona; tras «Revocar», el mismo enlace da 404; un token inventado da 404.
- [ ] **Step 3: Commit** `git commit -m "Cancioneros: enlace público con programa y letras permitidas"`.

### Task 6: Sin señal

**Files:**
- Create: `app/api/cancioneros/[id]/sin-conexion/route.ts` (GET con sesión; 200 con el JSON de `armarCancioneroSinConexion`, 404 si la RLS no deja leer)
- Create: `app/componentes/sin-conexion/guardar-cancionero.tsx` (igual que `guardar-misa.tsx`: se guarda solo al abrir el cancionero, avisa «Listo sin conexión»)
- Modify: `lib/sin-conexion-almacen.ts` — `cancionerosGuardados(): CancioneroSinConexion[]`, `guardarCancionero(c: CancioneroSinConexion): boolean` (aplica `cancionerosVigentes`)
- Modify: `app/sin-conexion/vista.tsx` — sección «Cancioneros guardados» que lee y muestra con el mismo lector que las celebraciones
- Modify: `app/cancioneros/[id]/page.tsx` — montar `guardar-cancionero.tsx` para quien puede leerlo (dueño o compartido con cuenta)

**Interfaces:**
- Consumes: `armarCancioneroSinConexion`, `cancionerosVigentes`, `leerCancionerosGuardados`, `CLAVE_CANCIONEROS_SIN_CONEXION` (Task 2).

- [ ] **Step 1: Implementar** los archivos de la lista.
- [ ] **Step 2: Verificar con Playwright**: abrir un cancionero compartido como director → aparece «Listo sin conexión»; poner el contexto offline (`context.setOffline(true)`), ir a `/sin-conexion` → se ve el cancionero con sus cantos en el tono fijado.
- [ ] **Step 3: Commit** `git commit -m "Cancioneros: lectura sin señal"`.

### Task 7: La IA crea el borrador

**Files:**
- Modify: `lib/motores/widget-receta.ts` (`instruccionesParaModelo`: agregar la línea «Si el pedido es armar o crear un cancionero o una lista de cantos para una ocasión, responde {"cancionero": "<título corto en español, máximo 80 letras>"}.» y pedir que `error` tenga como máximo 160 letras)
- Modify: `app/widgets/acciones.ts` (`armarWidget` devuelve también `{ ok: true; cancionero: string }` cuando `pedidoDeCancionero` lo detecta, antes de `validarReceta`; si la persona no tiene `armar_cancionero`, el error «No tienes permiso para armar cancioneros.»)
- Modify: `app/widgets/nuevo-widget.tsx` (con `cancionero`: tarjeta «¿Creo el cancionero «<título>»?» con botón «Crear y elegir cantos», que llama `crearCancionero({ titulo })`; y la idea «armar un cancionero» en `IDEAS`)

**Interfaces:**
- Consumes: `pedidoDeCancionero`, `recortarMotivo` (Task 2); `crearCancionero` (Task 3).

- [ ] **Step 1: Test** en `widget-receta.test.ts`: `instruccionesParaModelo([])` contiene `"cancionero"`. Correr → falla; agregar la línea → pasa.
- [ ] **Step 2: Implementar** los cambios de acciones y del componente.
- [ ] **Step 3: Verificar en local con la IA real** (la clave está en el entorno local si existe; si no, simular la respuesta en la prueba de la acción): pedir «quiero armar un cancionero para la misa de mi abuelita» → aparece la tarjeta; «Crear y elegir cantos» lleva a `/cancioneros/<id>/editar` con ese título. Un pedido imposible muestra un error que termina en palabra entera o «…».
- [ ] **Step 4: Commit** `git commit -m "Widget: la IA crea el borrador de un cancionero"`.

### Task 8: Cierre

- [ ] **Step 1:** `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint app lib`, `npm run verificar:rls:local`, `npx next build` → todo en verde.
- [ ] **Step 2:** Borrar los scripts `app/.tmp-*.mjs` y los datos de prueba creados en la base local.
- [ ] **Step 3:** Pedir el «sí» del dueño; aplicar `20261226000000_cancioneros.sql` en producción y verificar (3 tablas con RLS, funciones, `cantos.letra_publica`); recién entonces `git merge --ff-only` a `main` y `git push`.
