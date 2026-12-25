# Cancioneros personales — diseño (2026-12-25)

## Por qué

Un miembro le escribió al widget de Hoy «quiero armar un cancionero para la misa de mi abuelita» y la
IA respondió «no puedo». El widget solo **muestra** cosas que ya existen; lo que esa persona quería
era **armar** algo propio.

El dueño lo define así: **cada persona arma sus cancioneros desde su perfil, de forma personal**
(«Misa de mi abuelita», «Cumpleaños de mamá», «Retiro de jóvenes»). No son del coro: no pasan por el
director ni aparecen en Celebraciones. **Si quiere, los comparte.**

## Objetivos

1. Cualquier persona vinculada a un coro crea, nombra, ordena y borra sus cancioneros.
2. Un cancionero es una lista ordenada de cantos del repertorio de su coro, cada uno con su tono.
3. Se lee igual que una celebración: un canto tras otro, con el tono fijado.
4. Se comparte de tres formas, combinables:
   - **con su coro**: los miembros del coro lo ven en «Cancioneros del coro»;
   - **con personas puntuales** de la app;
   - **con cualquiera que tenga el enlace**, sin cuenta (ver «Enlace público»).
5. Cuando alguien le pide al widget «armar un cancionero para…», la IA **crea el borrador** con ese
   título y lleva a la persona a elegir los cantos. No inventa cantos.

## No-objetivos

- No es una celebración del coro: no tiene inscripciones, ni lecturas, ni historial «cantado»,
  ni entra en «la próxima misa».
- No hay tipo «Exequias» (el dueño lo descartó).
- No se editan entre varios: solo el dueño modifica su cancionero. Compartir es solo para leer.
- No se copian cantos fuera del repertorio: un cancionero solo referencia cantos del coro.

## Anti-objetivos (sería un fracaso aunque funcione)

- Que el enlace público saque letras o cifrados que el coro no puede publicar (PRD §18, riesgo 1:
  el *Cancionero Misionero* prohíbe la reproducción; §18-4 dejó el enlace público pendiente de eso).
- Que un cancionero compartido deje ver cantos de un coro a quien no pertenece a él, salvo por el
  camino controlado del enlace público.
- Que la tabla nueva afloje las políticas de `misas`.

## Restricciones

- Reglas no negociables del CLAUDE.md: RLS en la misma migración con sus casos en
  `supabase/seed/verificar-rls.ts`; motores puros con test; nada derivado persistido.
- Repo público: el enlace usa un token aleatorio, nunca el id ni datos personales.
- 360 px sin scroll horizontal.

## Enfoques considerados

- **A. Cancionero propio, aparte de las misas (elegido).** Tablas nuevas (`cancioneros`,
  `cancionero_cantos`, `cancionero_compartido`). No toca la seguridad de `misas`, que es la más
  probada. Costo: adaptar el modo de lectura de la misa para que también lea un cancionero.
- **B. Celebraciones con dueño personal.** Reusa armador y lectura tal cual, pero mezcla lo
  personal y lo del coro en `misas` y complica sus políticas justo donde están más probadas.
  Descartado.
- **C. Que la IA lo arme dentro de un widget.** Un widget es una vista, no un documento: no se
  reordena, no fija tonos, no se comparte bien. Descartado.

## Lo decidido por el dueño

- Personal, desde el perfil de cada uno; se comparte si quiere.
- Compartir: coro, personas puntuales y enlace público, las tres.
- IA: crea el borrador vacío con el título y lleva a elegir cantos.
- **Sin señal:** el cancionero se guarda para leer sin conexión, igual que una celebración. Lo
  puede guardar el dueño y también quien lo recibe compartido con cuenta (coro o por nombre). Se
  reusa lo que ya existe (`guardar-misa.tsx`, `api/misas/[id]/sin-conexion`,
  `lib/sin-conexion-almacen.ts`, `public/sw.js`, `lib/motores/sin-conexion.ts`), adaptado.
  El enlace público no se guarda sin conexión.
- **El director puede dejar de compartir con el coro** el cancionero de un miembro (pone
  `compartido_coro = false`). No lo borra ni lo edita: sigue existiendo para su dueño.
  Capacidad `moderar_cancionero` ('solo_director'); política de update limitada a esa columna
  (función `security definer` `dejar_de_compartir_cancionero(uuid)`, como `aprobar_celebracion`).
- Enlace público: **programa con letra propia**. Sin cuenta se ve el programa (título del
  cancionero, y por canto su título y su momento si lo tiene); la letra (sin acordes) se muestra
  solo en los cantos marcados «letra pública». El resto dice «Letra disponible en la app».

## Decisiones mías (corregibles)

- **Marca «letra pública» por canto** (`cantos.letra_publica boolean not null default false`).
  La pone solo el director, desde la ficha del canto. Por defecto apagada: nada sale sin decisión.
  En el enlace público se muestra **solo la letra**, nunca acordes ni diagramas.
- **Dónde vive:** Perfil → «Mis cancioneros» (`/cancioneros`), y un acceso desde la lectura de un
  canto: «Agregar a un cancionero» junto al corazón de favoritas. «Cancioneros del coro» como
  sección de la misma página.
- **Momento opcional por canto:** el cancionero no tiene momentos fijos; cada canto puede llevar un
  rótulo libre corto (ej. «Entrada», «Despedida») para el programa. Texto libre, opcional.
- **Personas puntuales:** se eligen entre los miembros del mismo coro (no hay directorio global de
  usuarios; buscar entre coros sería un problema de privacidad).
- **Enlace público:** token aleatorio de 22+ caracteres en `cancioneros.token_publico` (nulo =
  apagado). El dueño lo activa, lo copia y lo puede revocar (se borra el token; el enlace viejo
  deja de funcionar). La ruta pública `/c/[token]` lee con el cliente de servidor mediante una
  función `security definer` que devuelve solo el programa y las letras permitidas — sin abrir la
  RLS de `cantos` a anónimos.
- **Si alguien deja el coro:** deja de ver los cancioneros de ese coro, propios o compartidos
  con él: todas las políticas de lectura exigen además `puede_ver_coro(coro_id)`. Nada se borra; si
  vuelve, los recupera. El enlace público de un dueño que se fue deja de funcionar (la función
  pública también lo comprueba). Una persona en dos coros: el cancionero queda atado al coro
  activo al crearlo.
- **Compartidos conmigo:** sección propia en `/cancioneros`, junto a «Mis cancioneros» y
  «Cancioneros del coro».
- **Cantos borrados o archivados:** si un canto del cancionero se archiva, sigue apareciendo para el
  dueño con aviso «archivado»; en el enlace público se omite su letra.
- **IA:** nueva intención en la receta del widget, `crear_cancionero` con `titulo`. La acción crea
  el cancionero y redirige a `/cancioneros/[id]/editar`. Si la IA no reconoce el pedido, el error
  ya no puede salir cortado (hoy se trunca: «o los cant»).
- **Permisos:** capacidades nuevas `armar_cancionero` ('solo_vinculado') y `marcar_letra_publica`
  ('solo_director'). Externos y pendientes no.

## Modelo (para el constructor)

- `cancioneros (id, perfil_id, coro_id, titulo, compartido_coro bool, token_publico text null unique, created_at, updated_at)`
- `cancionero_cantos (id, cancionero_id, canto_id, coro_id, orden, transposicion smallint null, rotulo text null)`
  con foránea compuesta a `cantos(id, coro_id)` como el resto.
- `cancionero_compartido (cancionero_id, perfil_id)`.
- RLS (toda lectura exige `puede_ver_coro(coro_id)`): el dueño lee y escribe; leen también los
  del coro si `compartido_coro`, y quien tiene fila en `cancionero_compartido`. Escribir solo el
  dueño, salvo `dejar_de_compartir_cancionero` del director.
- El orden de los cantos lo calcula un motor puro (reusar el de la misa si encaja).

## Lo que queda al constructor

- Cómo se reusa la lectura de la misa (componente compartido o adaptador).
- Diseño visual de las pantallas, siguiendo `docs/DESIGN.md`.
- Mensajes exactos de la UI.

## Relación con el cambio en curso

La rama `celebraciones-nombre` (Misas → Celebraciones, tipo Ensayo, sin campo libre) se termina y se
sube antes; este proyecto parte después, sobre ella.
