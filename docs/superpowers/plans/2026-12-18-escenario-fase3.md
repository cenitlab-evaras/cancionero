# Escenario en la app — Fase 3 (director y admin) — Implementation Plan

**Spec:** `docs/superpowers/specs/2026-12-16-escenario-app-design.md` (§5, Fase 3)
**Maqueta aprobada:** `app/.maqueta/director.html` (6 pantallas: Hoy, Misas, Armar la misa, Canciones, Miembros, Admin).
**Base:** `main` en `e06669f` (Fases 1 y 2 ya en producción).

**Goal:** llevar las pantallas de **director y admin** al lenguaje Escenario y **retirar definitivamente
el nivel (Fácil/Media/Alta) de la presentación**: sin selector, sin etiquetas, sin portones de nivel;
lo que se ofrece se decide por rol y capacidades reales (`puede()` + RLS). Cabecera Escenario en todas
las pantallas (sin etiqueta de rol ni sol/luna; el tema se cambia en Perfil).

## Global Constraints (heredadas)

- RLS, esquema y migraciones **sin cambios**. Motores puros en `lib/motores/` con `.test.ts`.
- No tocar el motor de cifrado ni JetBrains Mono 0.6em.
- Tokens Escenario y tipografía ya globales (Archivo display, Atkinson cuerpo/UI, JetBrains Mono cifrado).
  Sin textos <12px, controles ≥44px, foco visible existente, sin scroll horizontal a 360px, sin emojis.
- Español de Chile, tutear. No romper funcionalidades existentes (crear/editar misa, armar por momento
  con reordenar/quitar/agregar, fijar tono, lecturas, inscripciones, invitar, aprobar cuentas, archivar,
  selección múltiple, gestos, herramientas, sugerencias, versiones, ensayar).
- La barra de nav ya es: director **Hoy · Misas · Perfil**; admin sin coro **Cuentas y coros · Más**.
- Al terminar: `npm test`, `npm run lint`, `npm run build` verdes; Playwright a 360×780 por rol.

## Review Focus

- **Sin niveles visibles**: ninguna pantalla muestra «Fácil/Media/Alta», «Nivel», «Tu nivel», ni portón
  `PantallaNivel`. Un director/miembro con `modo` guardado en `facil` ve y usa las mismas pantallas que
  en `alta` (sujeto a `puede()`); en lectura del canto, `facil` ya no apaga herramientas ni acordes.
- **Cabecera única**: todas las pantallas de gestión usan la cabecera Escenario (escudo/coro + acciones
  opcionales + avatar que va a `/mi-perfil`), sin «Director»/«Administrador» ni sol/luna ni barra de
  búsqueda global bajo la cabecera. El admin sin coro ve «Cancionero» + inicial y su barra Cuentas y
  coros · Más. Los `sticky` debajo de la cabecera siguen alineados (si la cabecera deja de ser sticky,
  revisar esos `sticky top-14`).
- **Director conserva todo**: Hoy (bandeja + misa destacada con Empezar/La misa/Armar + atención),
  Misas (próximas/sin fecha/celebradas + Nueva), Armar la misa (contexto, cantos por momento,
  reordenar/quitar/agregar, fijar tono), Canciones (filtros, búsqueda, selección, archivar, próxima
  misa/ensayar), Miembros (invitar/quitar), Herramientas, Historial, Sugerencias.
- **Admin conserva todo**: Cuentas y coros (invitar director, aprobar pendiente con rol, lista de
  coros/cuentas) en Escenario, y «Más» sigue funcionando.
- **Regresión del miembro**: Mi misa, Buscar, Perfil, ficha y lectura siguen pasando (barra de lectura,
  Aa, Acordes, siguiente) y no aparecen controles de gestión que no le corresponden.

## Tasks

### Task 1 · Cabecera Escenario global

- `app/componentes/cabecera.tsx`: reescribirla para renderizar la cabecera Escenario (misma que
  `cabecera-escenario.tsx`: escudo del coro + nombre + `acciones` opcional + avatar/inicial `Link` a
  `/mi-perfil` + `BarraNav`). Sin rol (`nombreDelRol`), sin `ConmutadorTema`, sin `BuscadorGlobal`.
  Aceptar la prop `buscador` como no-op para no romper llamadas existentes.
- Admin sin coro: mostrar logo de la app (`/iconos/icono-192.png`) y «Cancionero» (no «Cantoral»).
- Revisar usos de `Cabecera` con `acciones` (p. ej. Hoy con `Ayuda`) para que la acción siga visible en
  44px y `sticky top-14` / offsets no queden descuadrados. Unificar `CabeceraEscenario` y `Cabecera`
  si es más simple (un solo componente) manteniendo imports.
- Quitar referencias a `BuscadorGlobal` si queda sin uso; borrar componente/hoja si nadie la usa.

### Task 2 · Retirar el nivel de la presentación

- Buscar `nivelPermite`, `nivelMinimo`, `PantallaNivel`, `nivel`, `NIVELES`, `NOMBRES_NIVEL`, `sesion.nivel`,
  `esFacil`, `facil`, `alta` en `app/`. Quitar los portones `PantallaNivel` de `historial`, `sugerencias`,
  `repertorio`/`canciones`, `misas`, `herramientas`, `coro/miembros` y cualquier otro: la página procede y
  `puede()`/RLS deciden.
- `app/mas/page.tsx`: un solo listado por rol/capacidades (sin ramas de nivel); se conservan los accesos
  que ya existían (Miembros, Historial, Sugerencias, Cantos archivados, Tus favoritas, Mi perfil,
  Herramientas, Tus coros si >1, Cuentas y coros si puede, Tema si aplica, Salir). Admin sin coro: Mi
  perfil/lo suyo + Salir. El tema ya vive en Perfil; no duplicar.
- Lectura (`app/repertorio/[cantoId]/page.tsx` y `app/misas/[id]/[filaId]/page.tsx`): `facil = false`
  para todos (acordes tocables, herramientas de lectura, diagramas según acordes). Las secciones de
  gestión de «Sobre este canto» (historial, versiones, marcado, resumen) se muestran al **director/admin**
  (`rolLocal === 'director'` o rol global admin), no al miembro; las acciones siguen con `puede()`.
  El resto de páginas que usaban `nivel` para presentación se simplifica igual.
- `lib/motores/nivel.ts` y `nivel-rutas.ts` con sus tests **se conservan** (motor puro); pueden quedar sin
  consumidores en UI. No romper tests.

### Task 3 · Hoy (director) — `app/page.tsx` + ficha

Per maqueta «Hoy · bandeja»: `h1` «Hoy» + subtítulo «N misas por delante»; misa destacada en caja suave
con bloque de fecha (día grande / mes), «En N días» acento + píldora de estado, título 23px, meta
(celebración · cantos · anotados), botón primario **Empezar** y dos botones borde **La misa** / **Armar**
(los mismos `href` actuales); sección «Lo que pide atención» con filas (inscripciones/lecturas/
sugerencias según datos y capacidades existentes) y «Ya celebradas este año: N → Ver» (link a `/misas`).
Mantener la lógica de datos actual y `rutaInicial`. Sin tarjetas anidadas.

### Task 4 · Misas y detalle — `app/misas/page.tsx`, `app/misas/[id]/page.tsx`

- Lista: `h1` Misas + botón «+ Nueva» (`/misas/nueva`), segmento simple o secciones por estado
  (**Próximas** por mes, **Sin fecha**, **Ya celebradas**), cada fila con date-block (día/mes),
  eyebrow «En N días», píldora Lista/Sin cantos, título serif/Archivo, meta, chevron; los `href` y datos
  existentes se conservan. Reemplazar el calendario mensual por esta lista (si algún helper del
  calendario queda sin uso, borrarlo). Estados vacíos claros.
- Detalle `[id]`: cabecera Escenario, título, fecha · cantos, acciones Empezar/Editar (y archivar si
  existe), lecturas, cantos por momento con tono y Quitar (solo director), «Quién va»/Inscripción. Estilo
  Escenario (filas/filetes, botones 44px, sin tarjetas con sombra).

### Task 5 · Armar la misa — `app/misas/[id]/editar/*`

Estilo Escenario sobre la lógica existente: cabecera + volver, título misa, contexto Celebración/Lugar
compacto + «Guardar contexto», «En la misa · N», grupos por momento con «+» para agregar y filas de
canto con tono (mono acento/azul según diseño), controles ↑ ↓ − en botones 44px, y la sección de
agregar del repertorio (buscador + resultados +). No cambiar acciones ni reglas (transposición por fila,
`moverCanto`, etc.). Cuidado con el tamaño del cliente `armador.tsx`: restyle de clases sin reescribir
su lógica.

### Task 6 · Canciones (repertorio) — `app/repertorio/*`

Página `/repertorio` estilo maqueta «Canciones»: `h1` Canciones + «+ Nuevo» (`/repertorio/nuevo`),
buscador, segmento Por momento / Todas / Seleccionar, chips de momento, filas con título 16-17px,
tono y veces cantada; «Próxima misa» / «Ensayar» / «Archivar» (y gestos/selección) siguen funcionando
en los componentes cliente existentes (`vista-todas`, `filtros`, `fila-canto`, `buscador`, `atajos`,
`seleccion`). Restyle con tokens (filas/filetes, 44px); no romper handlers.

### Task 7 · Miembros, Herramientas y Admin — `app/coro/miembros/*`, `app/herramientas/*`, `app/admin/perfiles/*`

- Miembros: estilo maqueta (lista en caja con inicial, «Quitar» en 44px, invitar miembro con campo +
  botón primario y nota, pendientes). Conservar acciones y permisos.
- Herramientas: cabecera nueva (ya viene de Task 1) y filas con interruptores 44px legibles acorde a
  tokens; sin cambios de lógica.
- Admin (`/admin/perfiles`): estilo maqueta «Cuentas y coros»: `h1`, subtítulo, cuentas con estado
  (Pendiente/role) y Aprobar/Rol en 44px, Invitar director (selector de coro + correo + botón), lista de
  coros. Conservar `panel.tsx` y acciones; cabecera Escenario del admin sin coro.
- Perfil del director: agregar «Tus favoritas» a Tu actividad/cuenta si es simple; el resto ya quedó en
  Fase 1.

### Task 8 · Verificación y commit

- `npm test`, `npm run lint`, `npm run build` verdes (756+ tests; si se agrega algún motor nuevo, con tests).
- Playwright 360×780 con dev en :3002 (`NEXT_PUBLIC_SUPABASE_URL=http://localhost:3002/supabase
  SUPABASE_DEV_PROXY_TARGET=http://127.0.0.1:56321 npm run dev -- -p 3002`, login con `SEED_PASSWORD` de
  `.env.development.local`; reiniciar el dev server tras editar si no recarga; si no hay misa futura,
  usar la local existente o crear/borrar una temporal):
  - director: `/`, `/misas`, `/misas/<id>`, `/misas/<id>/editar`, `/repertorio`, `/coro/miembros`,
    `/herramientas`, `/historial`, `/sugerencias`, `/mas`, `/mi-perfil` → 200, sin errores de consola,
    `scrollWidth ≤ 360`, cabecera sin «Director»/sol/luna, textos del nuevo diseño ≥12px, controles del
    nuevo diseño ≥44px en alto.
  - admin (`admin@cantoral.local`): `/admin/perfiles` con cabecera «Cancionero» + avatar y barra
    Cuentas y coros · Más; `/mas` 200.
  - miembro (`musico@cantoral.local`): regresión de `/`, `/buscar`, `/mi-perfil`, `/mi-perfil/ficha` y
    lectura (barra Aa/Acordes/Siguiente).
  - Nivel retirado: poner temporalmente `preferencias_perfil.modo = 'facil'` para el director en la base
    local, verificar que `/historial`, `/sugerencias`, `/repertorio` y la lectura funcionan igual y no
    aparece ninguna mención a Fácil/Media/Alta; restaurar el valor.
- Capturas en `/private/tmp/f3-*.png` y revisarlas; arreglar desbordes antes de commitear.
- Commits convencionales en español en la rama `escenario-fase3` (no mergear, no pushear). Reportar
  archivos, decisiones, tests/build/lint y checks Playwright con lo que quedó pendiente.
