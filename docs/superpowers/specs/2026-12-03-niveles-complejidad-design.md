# Niveles de complejidad: Fácil · Media · Alta — diseño

**2026-12-03** · Cantoral · enfoque elegido: **A · piso por rol**

## Intención

Hoy la app tiene dos superficies, `simple` y `normal`, que se solapan con el rol:
el miembro cae en simple y el director siempre ve normal. Queremos un **arco de
tres niveles de profundidad** que reemplace esa dicotomía:

- **Fácil**: lo mínimo para cantar. Mi misa, un botón «Empezar», letra grande, sin
  menús de coro ni herramientas. Si no hay misa, buscar para no quedar en una
  pantalla vacía.
- **Media**: lo cotidiano. Lectura, búsqueda, favoritas, misas y las herramientas
  de lectura; sin historial, sugerencias ni edición.
- **Alta**: todo lo que el rol permite. Historial, sugerencias, archivados,
  herramientas, edición y corrección.

El **sistema propone un nivel según el rol**; la persona lo cambia cuando quiere.
La **tarea** (Cantar / Cantar + instrumento) y los **permisos** siguen aparte: el
nivel decide cuánta profundidad se ofrece, no qué se puede hacer.

## Objetivos

1. Reemplazar `simple`/`normal` por `Facil`/`Media`/`Alta` en todo el producto.
2. Que el nivel no deje a nadie sin su tarea central (**piso por rol**): el
   director conserva planificar; el miembro conserva buscar.
3. Que el nivel se cambie fácil y se recuerde (Mi perfil).
4. Que el nivel no sea una promesa que se filtra: una pantalla oculta por nivel
   no se abre por URL; ofrece subir de nivel o volver.
5. Que el arco se sienta interactivo: la navegación, la portada, el menú y la
   lectura responden al nivel; el cambio es inmediato y optimista.

## No objetivos

- No cambia la RLS, las capacidades ni la matriz de permisos.
- No es una app distinta por nivel: es el mismo shell con distinta profundidad.
- No hay niveles por contexto: un solo nivel global por persona.
- No se toca multi-coro, la marca por coro ni la entrada por parroquia.
- No se rediseña el mundo visual: mismas piezas, mismos tokens.

## Anti-objetivos

- **Adivinar por comportamiento.** Nada de inferir el nivel por uso: eso encierra
  a la persona en un nivel que no eligió. Default por rol y cambio explícito.
- **Convertir Fácil en «sin cifrado».** El nivel oculta herramientas, no el
  cifrado: si la tarea es Cantar + instrumento, Fácil muestra acordes y tono.
- **Dejar un callejón.** Fácil sin misa tiene buscar; Media sin historial tiene
  Mi perfil; cualquier pantalla bloqueada tiene salida.
- **Un director sin planificar.** Fácil para un director conserva Hoy, Misas y
  el armado; pierde el catálogo, los miembros y los avanzados.

## Estado actual que se reemplaza

- `preferencias_perfil.modo` guarda `simple`/`normal`; `modoEfectivo` resuelve
  admin/director/normal, miembro/simple.
- `sesion.modo` alimenta la barra, la portada, el menú, la lectura y el tamaño
  de letra.
- `TarjetaTarea` (primer ingreso) escribe `modo='simple'` + `mostrar_acordes`.
- `BotonModo` en «Más» alterna simple/normal con «Volver a Normal / Modo simple».
- `favoritas` y el retorno `?desde=` ya funcionan en los dos modos.
- El admin sin coro aterriza en `Cuentas y coros` con barra propia.
- `rutaInicial` devuelve `/repertorio` al miembro; `/` decide Mi misa o Hoy según
  `modo`.

## Enfoque elegido: piso por rol

Se consideraron tres formas de cruzar el nivel con el rol:

- **A · Piso por rol (elegida).** El nivel quita herramientas avanzadas, nunca la
  tarea central del rol. El director conserva planificar en Fácil; el miembro
  conserva buscar. Es el único enfoque que cumple el arco sin romper el trabajo
  de nadie.
- **B · Corte total.** Fácil es una sola pantalla para todos; el director que la
  elige pierde planificar hasta subir. Más puro, pero deja a alguien sin poder
  trabajar.
- **C · Solo miembros.** Los niveles existen solo para miembros; el director
  siempre ve todo. Menos cambio, pero el arco no llega a quien más herramientas
  usa.

Se elige **A**.

## Modelo de datos y motor

### Guardado: reutilizar `modo`

Se reutiliza la columna `preferencias_perfil.modo` con tres valores nuevos:
`facil`, `media`, `alta`. No se crea una columna `nivel` paralela ni se deja
`modo` como dato muerto.

**Por qué:** la columna ya es la preferencia de presentación de la persona, la
migración es chica y no hay ventana de nombres distintos entre la base y el
código. El valor guardado sigue siendo una elección explícita; los valores viejos
se mapean.

Migración `20261203000000_niveles.sql`:

```sql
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

La migración se aplica **antes** del deploy nuevo, seguida de inmediato. La app
vieja que encuentre `facil`/`alta` los trata como «no eligió» (su normalizador solo
conoce `simple`/`normal`) y sigue leyendo con su default; lo único que falla en
esa ventana de minutos es un guardado de modo/tarea desde la app vieja, porque el
check nuevo rechaza `simple`/`normal`. No hay pérdida de datos: la acción muestra
su error y el cambio se repite después del deploy. La ventana se cierra apenas
entra la app nueva, que escribe solo los valores nuevos.

### Tipo y motor

- `lib/motores/modo.ts` pasa a `lib/motores/nivel.ts`:
  - `export type Nivel = 'facil' | 'media' | 'alta'`
  - `export type NivelGuardado = Nivel | null`
  - `nivelEfectivo({ rol, rolLocal, guardado })`.
- `nivelEfectivo`:
  1. **Admin sin coro** → `alta` fijo: ignora cualquier valor guardado, porque no
     tiene control para deshacerlo y su superficie es la instalación.
  2. Si `guardado` es un nivel, manda (incluye al **admin que también dirige**:
     usa el shell del coro y puede elegir Fácil/Media/Alta).
  3. `rolLocal === 'director'` → `alta`.
  4. `rolLocal === 'miembro'` → `facil`.
  5. Sin coro (`rolLocal === null`, usuario) → `media` (neutro; la pantalla
     relevante es «Tus coros» o el portón, no una superficie de lectura).
- `sesion.modo` pasa a `sesion.nivel`; `preferenciasDelPerfil().modoGuardado`
  pasa a `nivelGuardado`; el select de Supabase sigue leyendo la columna `modo`.
- `lib/motores/tamano-letra.ts`: `tamanoDeLectura(nivel, guardado, elegido)`
  devuelve Grande cuando `nivel === 'facil'` y no tocó «Aa»; Media y Alta usan
  lo guardado.

### Tarea aparte

`mostrar_acordes` sigue siendo la preferencia de tarea y no depende del nivel.
Fácil con **Cantar** = sin acordes; Fácil con **Cantar + instrumento** = acordes y
tono. El nivel no vuelve a apagar el cifrado.

## Portada e inicio

`/` deja de depender del modo:

- **Miembro** (cualquier nivel): `MiMisa`. Es su portada siempre; el nivel agrega
  navegación y herramientas alrededor, no le cambia la pantalla por la bandeja
  del director.
- **Director**: la bandeja de `Hoy`.
- **Admin que también dirige**: como un director, la bandeja de `Hoy` y el shell
  del coro; llega a **Cuentas y coros** desde «Más» en cualquier nivel.
- **Admin sin coro**: `Cuentas y coros` (`/admin/perfiles`), Alta fijo, sin
  control de nivel.
- **Usuario aprobado sin coro**: `/coros`, que ya tiene su vacío legítimo y dice
  qué hacer. La pantalla de `/esperando-aprobacion` conserva su mensaje
  `sin_coro` como respaldo para un rol aprobado que no es `usuario`; la portada
  del usuario sin coro es `/coros`.

`rutaInicial(sujeto, tieneCoro)` devuelve `/` para miembro y director aprobados con
coro, `/` para el admin con coro (shell del coro), `/admin/perfiles` para el admin
sin coro, `/coros` para un usuario aprobado sin coro y `/esperando-aprobacion` para
quien no está aprobado (o tiene un rol que la app no reconoce). `app/page.tsx` deja de tener el caso especial `/repertorio` y reparte por
rol, no por nivel:

```ts
if (destino !== '/') redirect(destino)
if (!sesion.coroActivo) redirect('/coros')
if (sesion.sujeto.rolLocal === 'miembro') return <MiMisa sesion={sesion} />
// director: Hoy
```

`MiMisa` recibe el nivel para mostrar u ocultar la tarjeta de tarea y los enlaces
de profundidad, pero la estructura (próxima misa, Voy/No voy, lecturas,
favoritas) se mantiene.

## Navegación por nivel y rol

| Rol | Fácil | Media | Alta |
|---|---|---|---|
| Miembro | Mi misa · Buscar · Más | Mi misa · Canciones · Misas · Más | Mi misa · Canciones · Misas · Más |
| Director | Hoy · Misas · Más | Hoy · Canciones · Misas · Más | Hoy · Canciones · Misas · Más |
| Admin que dirige | Hoy · Misas · Más | Hoy · Canciones · Misas · Más | Hoy · Canciones · Misas · Más |
| Admin sin coro | — | — | Cuentas y coros · Más (fijo) |

- **Miembro Fácil**: tres destinos. `Buscar` abre `/buscar`, una pantalla liviana
  de búsqueda que reutiliza `buscarCantos` y los resultados de Favoritas, sin la
  lista de guardadas. Si no hay misa, `Mi misa` ofrece buscar y favoritas.
- **Miembro Media/Alta**: cuatro destinos; `Canciones` es el repertorio, `Misas`
  el calendario.
- **Director Fácil**: conserva `Misas` y el armado; pierde `Canciones`, miembros
  y avanzados. `Hoy` mantiene Empezar/Armar.
- **Director Media/Alta**: el catálogo vuelve; los avanzados dependen del nivel.
- **Admin que dirige**: la misma barra que el director según el nivel; **Cuentas y
  coros** queda siempre en «Más → Administración», porque es su tarea de
  instalación y el nivel no la puede esconder. Puede elegir Fácil/Media/Alta.
- **Admin sin coro**: siempre Alta, sin control de nivel; su barra no cambia.
- La etiqueta del destino de portada es **Hoy** para director y admin que dirige,
  y **Mi misa** para el miembro.

La barra sigue mostrando icono y texto, estado activo por halo + peso + barra, y
no más de cuatro destinos. `Más` queda activo en las rutas que se alcanzan desde
él, incluida `/buscar` y `/favoritas` en Fácil.

La **búsqueda global de la cabecera** (`BuscadorGlobal`) se oculta en Fácil y se
muestra en Media y Alta. En Fácil la búsqueda vive en el destino `Buscar`; en un
director Fácil, esconderla es parte de «perder el catálogo». La portada de Fácil
sigue ofreciendo buscar si no hay misa.

## Menú «Más» por nivel

- **Miembro Fácil**: Tus favoritas, Mi perfil (con nivel, tarea y lecturas),
  Tema, Salir. Sin Herramientas, Historial, Sugerencias ni Miembros.
- **Miembro Media**: Tus favoritas, Mi perfil (con nivel, tarea y lecturas),
  Tema, Salir. Sin Historial, Sugerencias ni Herramientas.
- **Miembro Alta**: grupos actuales completos (El coro / Tu cuenta) con
  Historial, Sugerencias, Herramientas, Favoritas, Mi perfil, Tema, Salir.
- **Director Fácil**: Mi perfil (con nivel y tarea), Tema, Salir. Sin
  Miembros, Historial, Sugerencias, Archivados ni Herramientas.
- **Director Media**: Miembros, Tus favoritas, Mi perfil (con nivel y tarea),
  Tema, Salir. Sin Historial, Sugerencias, Archivados ni Herramientas.
- **Director Alta**: grupos completos (El coro / Tu cuenta / Administración).
- **Admin que dirige**: como el director en su nivel, más **Administración →
  Cuentas y coros** en todos los niveles.
- **Admin sin coro**: Mi perfil, Tema, Salir; sin control de nivel.

En **todos** los niveles y roles se conserva **Tus coros** cuando la persona
pertenece a más de uno: el nivel no toca multi-coro. El interruptor **Lecturas
del domingo** (`mostrar_lecturas`) se mueve de «Más» a **Mi perfil**, junto al
nivel y la tarea, **solo para miembros**: es la persona que ve Mi misa, y el
director no usa esa lectura.

## Lectura por nivel

El `simple` de la lectura pasa a `nivel === 'facil'`.

- **Fácil**: letra grande por defecto; manija con Aa, auto-scroll, siguiente y
  tono cuando hay acordes. Sin interruptor de «Acordes» (la tarea se cambia en Mi
  perfil), sin notación latina, sin láminas de diagramas, sin «Sobre este canto»,
  sin editar ni corregir.
- **Media**: se suman las láminas de diagramas, la notación y el interruptor de
  acordes; también la procedencia («Cancionero 2015, pág. 123»), «dar el tono»,
  quién canta, resaltar mi cuerda y la pestaña **Ensayar** si hay partitura. Se
  ocultan historial del canto, versiones, sugerencias, «Marcar quién canta»,
  editar, corregir y arrastrar acordes.
- **Alta**: todo lo que el rol permite, incluido «Sobre este canto» completo,
  historial, versiones, sugerencias, editar, corregir y arrastrar.

El retorno `?desde=` agrega `buscar` (`Volver a la búsqueda`). Los orígenes
existentes (`favoritas`, `misas`, `historial`, `sugerencias`) se mantienen; los
que el nivel no permite no se ofrecen. Sin `?desde=`, el ← vuelve a
`/repertorio` en Media/Alta y a **`/` (Mi misa)** en Fácil, para no mandar a nadie
a una pantalla que su nivel bloquea.

## Control de nivel

- Componente `SelectorNivel` en **Mi perfil**, para miembros, directores y el
  admin que dirige (cualquiera con coro activo que pueda guardar su preferencia):
  tres opciones con una línea cada una («Fácil: solo lo necesario para cantar»,
  «Media: buscar, misas y herramientas», «Alta: todo»). Patrón optimista +
  `router.refresh`, como `TamanoLetra`.
- Acción `guardarNivel({ nivel })` en `app/mas/acciones.ts` (reemplaza
  `guardarModo`), con validación zod y `guardar_preferencia_propia`.
- El **admin sin coro** no ve el control: su nivel es Alta fijo. El admin que
  dirige sí, porque usa el shell del coro.
- **Tarea para cualquiera que lea:** `TareaLectura` (Cantar / Cantar +
  instrumento) se ofrece en Mi perfil a miembros, directores y admin que dirigen,
  no solo a miembros. Es una preferencia personal de lectura y el nivel ya no
  implica cifrado. La tarjeta de primer ingreso sigue siendo solo del miembro,
  porque vive en Mi misa.
- `BotonModo` y la acción `guardarModo` se retiran; «Volver a Normal» / «Modo
  simple» desaparecen del menú. El cambio vive en Mi perfil.
- `TarjetaTarea` del primer ingreso:
  - **Cantar** → `nivel='facil'`, `mostrar_acordes=false`.
  - **Cantar + instrumento** → `nivel='facil'`, `mostrar_acordes=true`.
  - **Ver la app completa** → `nivel='alta'`, `mostrar_acordes` sin tocar.
  - Aparece cuando `nivelGuardado === null`; una vez elegido, no vuelve.

## Cuándo el nivel no alcanza

El nivel es presentación, no seguridad, pero una pantalla que la barra no muestra
no debe abrirse en silencio. Un portón compartido:

- `lib/motores/nivel-rutas.ts`: mapa puro `nivelMinimo(superficie, rolLocal)` y
  `nivelPermite(nivel, superficie, rolLocal)`, con test.
- Superficies y mínimos:

| Superficie | Miembro | Director |
|---|---|---|
| `catalogo` (`/repertorio`) | media | media |
| `misasLista` (`/misas`) | media | facil |
| `historial` | alta | alta |
| `sugerencias` | alta | alta |
| `herramientas` | alta | alta |
| `miembros` (`/coro/miembros`) | alta (si el rol lo permite) | media |
| `archivados` | alta | alta |
| `favoritas`, `miPerfil`, `misasDetalle`, `lectura` | facil | facil |

- Cada pantalla con superficie llama al portón con la sesión. Si no alcanza,
  renderiza `PantallaNivel` con el **mínimo real de esa superficie**: «Esto es
  parte del nivel Alta. Tu nivel es Fácil.» Según el caso, ofrece **Subir a
  Media** o **Subir a Alta** (guarda el nivel y refresca) y **Volver a Mi misa /
  Hoy**. No es un redirect mudo: explica y ofrece el cambio. Nunca ofrece un
  nivel que no desbloquea la pantalla.
- El portón nunca bloquea las pantallas centrales: lectura, detalle de misa,
  Mi perfil, Favoritas, ni el armado del director.
- El **admin sin coro** no pasa por el portón (no tiene superficies de coro). El
  **admin que dirige** sí, como un director: usa el shell del coro.

## Interacción y feedback

- El cambio de nivel es inmediato: `useOptimistic` + `router.refresh`; la barra y
  el menú se recalculan en el servidor.
- El portón de nivel dice el nivel actual y el que hace falta; el botón de subir
  es la acción principal.
- La búsqueda de Fácil vive en la URL (`?q=`), como Favoritas; recargar o volver
  no pierde el término.
- No se agregan animaciones nuevas; se respeta `prefers-reduced-motion`.
- Todos los destinos nuevos mantienen 44 px y texto visible.

## Permisos y datos

- La matriz de `lib/permisos.ts` no cambia; el nivel no concede ni quita
  capacidades. Un botón oculto por nivel sigue protegido por la action y la RLS.
- `mostrar_acordes`, `tamano_letra`, `mostrar_lecturas` y la ficha no cambian de
  dueño ni de alcance.
- `/buscar` usa `buscarCantos` con el coro activo; sin coro, el vacío legítimo.
- La migración no borra filas ni crea tablas.

## Verificación

- Tests puros:
  - `nivelEfectivo`: admin sin coro → alta aunque haya un valor guardado; admin
    con coro → elección explícita, default alta; director → alta; miembro →
    facil; usuario sin coro → media.
  - `tamanoDeLectura`: Fácil sin «Aa» → Grande; Fácil con tamaño elegido → el
    guardado; Media/Alta → el guardado.
  - `nivelPermite` / `nivelMinimo`: matriz de superficies por rol.
  - `volverDeLectura('buscar')` → `/buscar`.
- `rutaInicial`: miembro, director y admin con coro → `/`; admin sin coro →
  `/admin/perfiles`; usuario aprobado sin coro → `/coros`; sin aprobación →
  portón.
- Suite completa, `tsc`, `lint`, `build`.
- Playwright a 360 px, con sesión real de miembro, director y admin:
  - Primer ingreso del miembro: tarjeta; Cantar → Fácil sin acordes; instrumento →
    Fácil con acordes y tono; Ver todo → Alta.
  - Miembro Fácil: barra Mi misa · Buscar · Más; sin misa, buscar/favoritas;
    `/historial` muestra el portón con el mínimo **Alta**; subir a Alta desde el
    portón y llegar a la pantalla.
  - Miembro Media: Canciones y Misas; sin Historial ni Herramientas.
  - Miembro Alta: todo lo de miembro.
  - Director: Alta por defecto; al bajar a Fácil conserva Hoy/Misas/armado y
    pierde el catálogo; el portón ofrece Media.
  - Admin que también dirige: shell del coro, Hoy; puede bajar a Fácil y sigue
    con **Cuentas y coros** en Más; el control de nivel está en Mi perfil.
  - Admin sin coro: Cuentas y coros, sin control de nivel.
  - Director en Mi perfil: ve Cantar / Cantar + instrumento y puede apagar los
    acordes; la lectura en Fácil lo respeta.
  - 0 desbordes, 0 errores de consola.
- Aplicar la migración en local y comprobar el mapeo `simple→facil`,
  `normal→alta`.

## Riesgos y mitigaciones

- **Matriz de tres ejes** (nivel, tarea, rol): se explica con tres frases y el
  nivel es una sola preferencia; la tarea y los permisos no cambian de lugar.
- **Pantallas escondidas que se necesitan**: el portón explica y ofrece subir;
  las centrales nunca se bloquean.
- **Migración en producción durante el deploy**: se reutiliza `modo`; la app vieja
  ignora los valores nuevos. Aplicar la migración antes y desplegar enseguida.
- **Director en Fácil sin Miembros**: puede subir a Media; el piso conserva
  planificar, no administrar miembros.
- **Fácil con acordes**: se resuelve con la tarea; el nivel no toca el cifrado.

## Despliegue

1. Aplicar `supabase/migrations/20261203000000_niveles.sql` en producción
   **antes** del deploy. Es un `update` de `preferencias_perfil.modo`
   (`simple→facil`, `normal→alta`) y un `check` nuevo que acepta solo
   `facil/media/alta`; la app vieja ignora los valores nuevos y sigue
   funcionando.
2. Desplegar la aplicación.
3. **Reaplicar el ExtraHosts** de Dokploy después del deploy, como en los
   despliegues anteriores.

No hay tablas nuevas ni filas borradas: solo cambia el dominio de una columna
que ya existía.

## Lo que queda al constructor

- La copia exacta de cada nivel y del portón.
- El diseño fino de `/buscar` (campo, resultados, guardar).
- La lista definitiva de superficies y sus mínimos, si aparece una ruta nueva.
- Los íconos y el orden visual dentro de `Más` en cada nivel.
- La decisión de si Fácil muestra el botón de tema en `Más` o solo en Mi perfil.
