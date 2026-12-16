# Escenario en la app — diseño de implementación

**Fecha:** 2026-12-16
**Dirección elegida:** A · Escenario (maqueta aislada en `.maqueta/reingenieria/`, crítica Impeccable
28 → 31/40 y arreglos de ronda 2).
**Estado:** aprobada la dirección por el dueño; este documento fija cómo se baja a la app real.

## 1. Intención y porqué

Reingeniería de UI/UX móvil de Cantoral con el **miembro que lee y toca** como usuario central:
de pie, con la guitarra puesta, en la iglesia a oscuras, a veces con poca vista. El objetivo es
que abra la app y en un toque esté leyendo/tocando lo de la próxima misa, que no tenga que
entender niveles ni roles, y que la lectura sea un instrumento (letra grande, acordes legibles,
tono y tamaño al pulgar).

Decisiones asentadas (brainstorming + grill + crítica Impeccable, 2026-12-16):

- **3 pestañas** para el miembro: **Mi misa · Buscar · Perfil**. Niveles (Fácil/Media/Alta) y rol
  dejan de mostrarse en la interfaz del miembro. «Más» deja de ser cajón para el miembro.
- **Mi misa**: portada de acción única, «Empezar» grande al primer canto; «Voy / No voy» discreto;
  lista numerada de cantos con momento litúrgico y tono; «Lecturas de la misa».
- **Buscar**: favoritas como filtro (`Todas · Guardadas · Por momento`), búsqueda por título o
  momento y, en «Por momento», orden litúrgico. Estado vacío con motivo y salida.
- **Perfil**: cuenta y coro, ajustes de lectura (tema, tamaño de letra, acordes), «Tu actividad»
  (historial, sugerencias), cuenta/cerrar sesión; si es director, acceso a lo suyo.
- **Lectura**: cifrado acorde-sobre-letra monoespaciado (no se toca el motor de alineación),
  barra inferior delgada siempre visible (tono, letra, acordes, siguiente), interruptor de acordes
  en la lectura; se retira la elección «Cantar / Cantar + instrumento» (nada que decidir de
  antemano). **Esto es la Fase 2** (ver §5).
- **Identidad**: logo del coro y calidez se quedan; negro café casi puro, marfil y un solo acento
  ámbar; tipografía display nueva (Archivo) y se conserva Atkinson Hyperlegible Next para la
  interfaz por baja visión. Tema oscuro cálido de partida; claro y alto contraste se conservan.

## 2. Alcance

### Dentro — Fase 1 (este plan)

1. Tokens de color y tipografía Escenario en los temas existentes (oscuro pinta el mundo Escenario;
   claro y alto contraste siguen disponibles y AA).
2. Barra de navegación inferior: miembro = 3 pestañas; director = Hoy · Misas · Perfil; admin sin
   coro queda como hoy (Cuentas y coros · Más).
3. Cabecera de las pantallas del miembro (escudo, coro, acceso a Perfil).
4. `Mi misa` (`/` cuando es miembro) con la jerarquía de Escenario, conservando los datos y
   acciones actuales (inscripción Voy/No voy, empezar, cantos, lecturas, estados vacíos).
5. `Buscar` (`/buscar`) con filtros por URL (`?filtro=todas|guardadas|momento`), búsqueda existente
   y orden litúrgico.
6. `Perfil` (`/mi-perfil`) con secciones Escenario; la edición de ficha pasa a `/mi-perfil/ficha`;
   desaparecen de la vista el selector de nivel y «Cantar / Cantar + instrumento».
7. Actualización de `docs/DESIGN.md` y verificación integral a 360 px en la app corriendo.

### Fuera — Fases siguientes (cada una su propio plan)

- **Fase 2 — Lectura/tocar Escenario**: barra inferior delgada (Tono −/+, Aa, Acordes, Siguiente
  con nombre), cabecera con «1 de 5 · Momento · Tono E», fuente al pie, reflow del cifrado al
  cambiar tamaño y retiro del gate por nivel en la lectura. El restyle visual básico llega solo
  con los tokens de la Fase 1.
- **Fase 3 — Director y admin**: adaptar la bandeja Hoy, armar misas, repertorio, coro,
  herramientas y admin al lenguaje Escenario, y retirar definitivamente niveles/roles visibles.
- **Tema claro Escenario**: diseño fino del tema claro de la identidad nueva (se conserva el
  claro actual en Fase 1).

### Anti-metas

- No cambiar RLS, permisos ni esquema; no crear migraciones. Se usan las columnas/cookies que ya
  existen (`preferencias_perfil.mostrar_acordes`, `tamano_letra`, `mostrar_lecturas`, cookie
  `cantoral_tema`, `inscripciones`).
- No tocar el motor de cifrado (`lib/motores/renderizar-cifrado`, `cifrado-ancho`, `dos-columnas`,
  `acordes-sobre-letra`) ni la fuente monoespaciada de lectura (JetBrains Mono 0.6em).
- No romper URLs existentes ni el acceso a pantallas de director/admin.
- No usar gradientes decorativos, tarjetas anidadas ni emojis en UI.

## 3. Sistema visual (Escenario)

### 3.1 Tokens — tema oscuro (`:root`, `app/globals.css`)

| Token | Valor | Uso | Contraste contra `#0b0a08` |
| --- | --- | --- | --- |
| `--color-fondo` | `#0b0a08` | fondo | — |
| `--color-superficie` | `#15120e` | barras, filas, campos | — |
| `--color-superficie-alta` | `#1c1813` | hover / activo / pill de nav | — |
| `--color-borde` | `#2b241c` | filetes, separadores (no controles) | 1,4:1 |
| `--color-borde-fuerte` | `#85745f` | **borde de todo control interactivo** | 4,4:1 (4,1 sobre superficie, 3,9 sobre superficie-alta) |
| `--color-texto` | `#f5efe5` | texto principal | 17,3:1 |
| `--color-texto-tenue` | `#a89c8b` | metadatos | 7,3:1 |
| `--color-acorde` | `#ffae33` | **acorde y tonalidad, nada más** | 10,7:1 |
| `--color-acento` | `#ffae33` | marca, acción principal, lugar activo, foco | 10,7:1 |
| `--color-sobre-acento` | `#17110a` | texto encima del acento | — |
| `--color-peligro` | `#e5674f` | quitar / cerrar sesión | 5,9:1 |
| `--color-sobre-peligro` | `#0b0a08` | texto encima del peligro | — |
| `--color-exito` | `#6fbf73` | confirmación | 8,6:1 |

Reglas que se mantienen de DESIGN.md: el ámbar de acorde no se usa para contadores ni bordes;
en lectura solo acorde y tonalidad van en ámbar. `--border-fuerte` ≥3:1 obligatorio en controles.
Los temas `claro` y `alto` conservan sus valores actuales (ya medidos AA); no se tocan en Fase 1.

`COLOR_BARRA.oscuro` pasa a `#0b0a08` (`lib/motores/tema.ts`).

### 3.2 Tipografía

- **Display y títulos: Archivo** (Google Fonts vía `next/font`, variable `--fuente-display`,
  pesos 400–800). Reemplaza a Source Serif 4 en `--font-titulo`; `.titulo-libro`, `.titulo-pantalla`
  y `.numero-libro` la heredan.
- **Interfaz y cuerpo: Atkinson Hyperlegible Next** (se conserva: distingue l/I/1 y b/6; hay una
  persona con baja visión en el coro).
- **Cifrado: JetBrains Mono** (se conserva; 0.6em por carácter).

Escala (rem fija, sin clamp):

| Rol | Clase / tamaño |
| --- | --- |
| Título de misa (héroe de Mi misa) | `.titulo-misa`: 2.625rem / 1.0, Archivo 800, tracking −0.035em |
| Título de pantalla | `.titulo-pantalla`: 1.875rem / 1.05, Archivo 800, tracking −0.03em |
| Título de canto en lista | 1.125rem (18px), Archivo 700 |
| Etiqueta de sección / momento / eyebrow | 0.75rem (12px), 700, mayúsculas, tracking 0.1em, color tenue |
| Cuerpo / filas / botones | 0.875–1rem (14–16px), Atkinson 400–700 |
| Metadato | 0.8125rem (13px), tenue |
| Barra inferior | 0.75rem (12px), 600 |

Piso: ningún texto renderizado por debajo de 12px; cuerpo ≥14px; objetivos táctiles ≥44×44 px;
foco visible global de 2px con `--color-acento` (ya existe). Las etiquetas de 12px en mayúsculas
se limitan a metadatos (momento, sección, eyebrow); es una excepción documentada en DESIGN.md.

### 3.3 Superficies y componentes

- Se usan **filas y filetes** (`border-b border-borde`), no tarjetas con sombra.
- Botón primario: `bg-acento text-sobre-acento`, radios 16–24px, altura ≥56px (héroe 72px).
- Pill de estado (Voy): relleno acento con ✓; no seleccionado: borde `borde-fuerte`.
- Switch de acordes: pista marfil (`bg-texto`) con perilla oscura cuando está encendido; apagado:
  pista `superficie` con borde `borde-fuerte` y perilla tenue. Mismo componente en Lectura y Perfil.
- Nav activa: pastilla `bg-superficie` + texto acento + peso bold + `aria-current="page"` (forma y
  color, no solo color).

## 4. Pantallas de la Fase 1

### Mi misa (`/`, miembro) — `app/mi-misa.tsx`

- Cabecera Escenario: escudo del coro + «Coro San José» (nombre del coro activo) + avatar/inicial
  que enlaza a `/mi-perfil`.
- Eyebrow con la fecha («DOMINGO 20 DE DICIEMBRE · 19:00»), `h1.titulo-misa` con el nombre de la
  misa, meta «En 4 días · 5 cantos» y el control **Voy / No voy** (`Inscripcion simple` existente,
  como pill de 44px; si no cabe a 360px se apila).
- Botón héroe **Empezar** (Link a `/misas/{misa.id}/{primerFilaId}`) con «Momento · Título» del
  primer canto debajo; si la misa no tiene cantos: «Esta misa todavía no tiene cantos.» sin botón.
- Lista `ol` numerada: número mono tenue, momento (etiqueta 12px), título 18px, tono a la derecha
  en `text-acorde` usando `tonalidadDeLaFila(c.tonalidadOriginal, c.tonoDeMisa)`. Cada fila abre
  `/misas/{misa.id}/{filaId}`.
- Fila **Lecturas de la misa · N** (borde `borde-fuerte`, 44px) que enlaza a `/misas/{misa.id}`
  (allí viven las lecturas guardadas).
- Sin misa por delante: «Mi misa» + vacío con motivo y paso siguiente («No hay misas por delante.
  Cuando el director agende la próxima, aparece acá.») y filas «Buscar un canto» (`/buscar`) y
  «Tus favoritas» (`/favoritas`).
- Hook puro nuevo `lib/motores/portada-misa.ts`: `accionPrincipal(misa)` → `{tipo:'empezar',
  href, etiqueta}` o `{tipo:'vacia'}`; con tests.

### Buscar (`/buscar`) — `app/buscar/page.tsx`

- `searchParams`: `q` (string) y `filtro` (`todas` por defecto | `guardadas` | `momento`).
- Datos: `repertorioPorMomento(coro.id)` (todos los cantos agrupados), `favoritosDelCoro(coro.id)`,
  y `buscarCantos(coro.id, q, 20)` si hay texto. Se conserva el `q` en las URLs de filtros y en
  los enlaces a la lectura (`?desde=buscar&q=`).
- Hook puro nuevo `lib/motores/momentos.ts`: `gruposEnOrdenLiturgico(grupos)` ordena por
  `orden` ascendente y descarta grupos sin cantos; tests.
- Formulario GET a `/buscar` (input `name="q"`, `h-12`, borde `borde-fuerte`, icono lupa, botón
  submit `sr-only` para teclado).
- Segmentado de 3 `<Link>` con `aria-current` y altura 44px: Todas · Guardadas · Por momento.
- Encabezado de lista según filtro («Todos los cantos», «Guardadas», «Por momento») + contador
  «N cantos» (plural correcto).
- Filas: momento (12px), título, tono mono acento, `BotonFavorito` existente. En «Por momento»,
  subencabezados por momento en orden litúrgico.
- Vacío: con `q` → «Sin resultados para «q»» + «Prueba con el título del canto o con un momento:
  Entrada, Perdón, Comunión.» + botón «Ver todos» (link a `/buscar`). Sin `q` y `guardadas` →
  «Todavía no guardaste cantos» + «Toca el corazón de un canto para guardarlo y tenerlo a mano.»
  + «Ver todos». Sin coro: mensaje actual.

### Perfil (`/mi-perfil`) — `app/mi-perfil/page.tsx` + `/mi-perfil/ficha`

- Cabecera Escenario + `h1.titulo-pantalla` «Perfil».
- Fila de identidad (borde arriba/abajo): inicial en círculo acento, nombre (`sesion.nombre ??
  sesion.email`), nombre del coro, chevron; enlaza a `/mi-perfil/ficha` si puede editar ficha.
- **Lectura**: Tema (botón que cicla `siguienteTema` con la cookie y `data-tema`, muestra
  `NOMBRES_TEMA[tema]`; recibe `temaInicial` del servidor), Tamaño de letra (fila con −/+, ≥44px,
  guarda con `guardarTamanoLetra`; nombre del preset con `NOMBRES_TAMANO`), Acordes en la lectura
  (switch `role="switch"`, guarda con `guardarMostrarAcordes`), Lecturas de la misa (solo
  miembro; `InterruptorLecturas` existente).
- **Tu actividad**: Historial (`/historial`) y Sugerencias (`/sugerencias`), visibles según las
  mismas capacidades que hoy en `app/mas/opciones.tsx`.
- **Tu cuenta**: Mi ficha (`/mi-perfil/ficha`), Coro (director → `/coro`; con más de un coro →
  `/coros`), Cerrar sesión (`BotonSalir`, fila con `IconoSalir`, texto destructivo).
- **Dirección** (solo director): filas a `/misas`, `/repertorio`, `/coro`, `/herramientas` según
  permisos existentes. Admin sin coro: fila «Cuentas y coros» → `/admin/perfiles`.
- Se retiran de la vista `SelectorNivel` y `TareaLectura` («Cantar / Cantar + instrumento»); se
  borran esos componentes si nadie más los importa. La preferencia `mostrar_acordes` se gestiona
  con el switch de «Acordes en la lectura».
- `/mi-perfil/ficha`: página nueva con volver a `/mi-perfil`, título «Mi ficha», el cargador de
  ficha actual (`miFicha`, `edadEn`) y `<FormularioFicha>`; la barra sigue marcando Perfil.
- Hook puro: `NOMBRES_TAMANO` en `lib/motores/tamano-letra.ts` con test en su `.test.ts`.

### Navegación — `app/componentes/barra-nav.tsx`

Hook puro nuevo `lib/motores/navegacion.ts`:

```ts
export type DestinoNavId = 'mi-misa' | 'hoy' | 'buscar' | 'misas' | 'perfil' | 'mas' | 'cuentas'
export function destinosDeNav(sujeto: Sujeto, conCoro: boolean): DestinoNavId[]
```

| Caso | Destinos |
| --- | --- |
| admin sin coro | `cuentas`, `mas` (igual que hoy) |
| con coro y `ver_repertorio`, miembro | `mi-misa` (`/`), `buscar` (`/buscar`), `perfil` (`/mi-perfil`) |
| con coro y `ver_repertorio`, director | `hoy` (`/`), `misas` (`/misas`), `perfil` (`/mi-perfil`) |
| resto (sin coro o sin repertorio) | `mas` |

`mi-misa` queda activa también en `/misas`; `perfil` en `/mi-perfil/ficha`, `/historial`,
`/sugerencias`. Estilo de `DestinosNav`: pastilla activa, 44px, `aria-current`.

## 5. Fases siguientes (resumen)

- **Fase 2 — Lectura/tocar Escenario**: barra delgada fija con Tono −/+, Aa (cicla
  `siguienteTamano` 18/22/28 con reflow real), Acordes (reusa `guardarMostrarAcordes`) y
  Siguiente con nombre en el recorrido de la misa (`lib/motores/misa.ts#recorrido`); cabecera con
  «N de M · Momento · Tono E»; fuente del cancionero al pie; quitar el gate `facil` de la lectura
  para el miembro y la elección de modo. No cambia motores de cifrado.
- **Fase 3 — Director y admin** al lenguaje Escenario; retirar `nivel` de la presentación.

## 6. Criterios de aceptación de la Fase 1

- `npm test`, `npm run lint` y `npm run build` en verde (con los tests nuevos de motores).
- A 360 px, como `musico@cantoral.local`: barra de 3 pestañas sin niveles ni rol visibles; Mi misa
  muestra Empezar, Voy/No voy, cantos con tono y Lecturas; Buscar filtra por `?filtro=` y muestra
  vacío correcto; Perfil muestra secciones y `/mi-perfil/ficha` edita la ficha.
- Director conserva Hoy · Misas · Perfil; admin sin coro conserva Cuentas y coros · Más.
- Sin scroll horizontal, sin errores de consola, textos ≥12px, controles táctiles ≥44px y foco
  visible en las pantallas tocadas.
