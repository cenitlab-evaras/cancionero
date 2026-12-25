# Editar acordes sobre la letra — plan

Diseño: `docs/superpowers/specs/2026-12-25-editar-acordes-design.md` (con «Decisiones tras la revisión»).
Rama `editar-acordes`. TDD en los motores puros: test primero, verlo fallar, implementar.

## Tarea 1 · Silabeo con palabras del repertorio

- `lib/motores/silabas.test.ts`: casos de «sinuosos», «higuera», «corazón», «encontrarás», «cruzar»,
  «valentía», más diptongos/hiatos (`guion`/`ciudad`/`río`/`baúl`) y grupos `pr bl tr ch ll rr`.
- `lib/motores/silabas.ts`: corregir lo que falle (el motor ya existe desde H19-B).

## Tarea 2 · Motor `lib/motores/editar-acordes.ts`

Test primero en `lib/motores/editar-acordes.test.ts`:

- `modeloDeCifrado(cifrado)`: un verso por línea cruda que pinta acordes y tiene alguno; cada acorde
  con `id` = el ordinal de `renderizarCifrado`/`ubicarAcordes` y su **columna real**. Marca las
  líneas solo de acordes.
- `moverAcorde(modelo, id, columna)`: limita a `[0, tope]` (letra: su largo; solo acordes: largo + 8),
  reordena la línea por columna (puede cruzar a otro), empate conserva el orden previo.
- `moverLinea(modelo, linea, ±1)`: corre todos los acordes del verso conservando distancias; si uno
  toca el borde, no se mueve ninguno. Los amontonados en la misma columna real siguen juntos.
- `ajustarASilaba(texto, columna)`: la parada más cercana (inicios de sílaba + final de la letra);
  sin letra, la columna tal cual.
- `aChordPro(modelo)`: el ChordPro; sin cambios devuelve el cifrado idéntico byte a byte.
- `cambiosDe(original, modelo)`: cuántos acordes cambiaron de columna (el «Guardar (n)»).
- `soloCambianPosiciones(antes, despues, tocados)`: misma letra, mismas líneas no musicales, mismo
  multiconjunto de acordes por línea, y los no tocados en su misma columna.

## Tarea 3 · Acción `guardarAcordesEditados` (`app/repertorio/[cantoId]/acciones.ts`)

zod → `obtenerSesion` → `puede('editar_canto')` → leer canto → `cifrado === base` (si no, «Alguien
cambió este canto mientras editabas…») → `soloCambianPosiciones` → `validarCanto` → un solo `update`
con `.eq('updated_at', leído)` → una sola fila en `canto_version` (trigger). Sin cambios de RLS.

## Tarea 4 · Modo `?editar=1` en la ficha

- `app/repertorio/[cantoId]/layout.tsx` + `edicion.tsx`: proveedor cliente con el estado de la
  edición (base, modelo, pila de deshacer). Vive en el layout para que «atrás» (que quita
  `?editar=1`) no lo pierda: la lectura muestra el aviso «Tienes n cambios sin guardar» con
  Guardar / Descartar / Seguir editando.
- `page.tsx`: con `?editar=1` y `editar_canto`, cifrado original (sin transposición, sin Básico,
  acordes visibles), aviso «Editando en el tono original (C)», `EditorAcordes` en lugar de
  `ZonaAcordes`, `BarraEdicion` (Deshacer · Cancelar · Guardar (n)) en lugar de la barra de lectura,
  sin hoja de diagramas ni «Sobre este canto». El ← de la cinta pasa por el aviso si hay cambios.
- `editor-acordes.tsx`: pinta verso por verso con `renderizarCifrado` al ancho medido; arrastre
  horizontal (umbral 8 px, `touch-action: pan-y`, `user-select: none`) que cruza acordes y ajusta a
  sílaba al soltar; tocar acorde → ◀ ▶ (una letra, sin ajuste; flechas del teclado); tocar letra →
  «◀ línea ▶».

## Tarea 5 · Entrada y retiro del arrastre

- `app/componentes/barra-lectura-escenario.tsx`: «Editar acordes» en «⋯» con prop `editarAcordesHref`
  (solo la ficha de repertorio la pasa, y solo con `editar_canto`).
- `app/repertorio/[cantoId]/diagramas.tsx`: `ZonaAcordes` sin arrastre (queda el toque y
  «Corregir este acorde»); fuera `.con-arrastre` de `globals.css`.

## Verificación

`npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint app lib components`, `npx next build`;
app en :3007 con Playwright a 360 px y escritorio (entrar, cruzar, sílaba, ◀ ▶, línea, deshacer,
guardar → UNA `canto_version`, cancelar, conflicto por SQL, musico@ sin entrada). Restaurar el canto.
