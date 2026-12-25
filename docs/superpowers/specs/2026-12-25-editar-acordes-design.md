# Editar acordes sobre la letra — diseño

Fecha: 2026-12-25 · Estado: para aprobación del dueño

## Intención

Los cantos importados (dos columnas, internet, escaneos) quedan con los acordes corridos de la sílaba donde cambian; lo típico es una línea entera corrida 2–3 letras. Hoy el director arregla de a un acorde, con un arrastre que no deja pasar a los vecinos y que guarda una versión por cada acorde movido. El dueño quiere poder arreglar un canto completo cómodo, directo sobre la letra.

## Lo que el dueño eligió

Entre cuatro opciones (A modo edición de una línea con mantener apretado · B mover todos los acordes de la línea juntos · C modo edición del canto entero desde «⋯» · D ajuste automático a la sílaba), eligió la recomendación **C + B + D**.

## Approaches

- **A · Mantener apretado un acorde abre la edición de esa línea.** Gesto escondido, choca con la selección de texto del teléfono y con leer. Descartado como entrada principal.
- **C · Modo «Editar acordes» del canto entero, desde «⋯».** Visible, no interfiere con la lectura ni con el avance; guarda todo en una versión. **Elegido**, con B y D adentro.
- **Seguir con el arrastre actual mejorado.** No resuelve las líneas enteras ni las muchas versiones. Descartado.

## Diseño

**Entrada.** En la ficha `/repertorio/[cantoId]`, «⋯» → **«Editar acordes»**, solo con `puede('editar_canto')`. No en la celebración (`/misas/...`).

**Siempre en el tono original.** Al entrar, la vista muestra el cifrado guardado tal cual: sin transposición, sin cejilla, sin «Básico», con acordes visibles aunque el modo Letra estuviera activo. Un aviso arriba: «Editando en el tono original (C)». Al salir vuelve todo como estaba. *(Decisión de diseño: editar transpuesto obliga a traducir cada movimiento; no hace falta.)*

**Barra de edición.** Reemplaza a la barra de lectura mientras dura el modo: **Deshacer** · **Cancelar** · **Guardar (n cambios)**. El avance automático se detiene. En la zona del cifrado se desactiva la selección de texto del teléfono (`user-select: none`) y el desplazamiento vertical sigue funcionando.

**Mover un acorde.** Cualquier acorde se arrastra horizontalmente (dedo o mouse) y **puede pasar sobre otros** de la misma línea; el orden en la línea se recalcula. Al soltar, **se ajusta al inicio de la sílaba más cercana** (D). Tocar un acorde lo selecciona y muestra ◀ ▶ (44 px) que lo mueven **una letra exacta, sin ajuste**, para la precisión fina; en escritorio también con las flechas del teclado.

**Mover la línea entera (B).** Tocar la letra de una línea la marca y muestra **«◀ línea ▶»**: corre todos los acordes de esa línea una letra, conservando sus distancias. Los acordes no salen de los bordes de la letra (el que llega al borde se detiene y los demás también).

**Guardar.** Una sola escritura y **una sola versión** en el historial (`canto_version`). La acción recibe el cifrado nuevo y el cifrado sobre el que se editó; el servidor comprueba:
1. que el canto no cambió desde que se abrió el modo (si cambió: «Alguien cambió este canto mientras editabas. Recarga para ver la versión nueva.»);
2. con un motor puro, que **solo cambiaron posiciones de acordes**: misma letra, mismos acordes en el mismo orden por línea salvo los cruces hechos en la edición (es decir, mismo multiconjunto de acordes por línea y misma letra);
3. `validarCanto`.

**Cancelar / salir con cambios.** Cancelar descarta. Si hay cambios sin guardar y se intenta salir (volver, otra pantalla), aviso en la página «Tienes n cambios sin guardar» con Guardar / Descartar — sin diálogos del navegador.

**El arrastre de la lectura se retira.** Fuera del modo edición los acordes ya no se arrastran (evita moverlos sin querer al leer). «Corregir este acorde» desde la hoja de diagramas se queda como está.

## Decisiones tras la revisión (llamadas de Claude, el dueño puede corregirlas)

1. **La unidad es el verso del cifrado**, no el renglón que se ve. A 360 px un verso se parte en 2–3 renglones (`partirAlAncho`, `bajarAcordesQueNoCaben`); el modelo editable trabaja sobre el verso y la vista se recalcula en cada movimiento. «◀ línea ▶» corre el verso entero; un acorde arrastrado puede pasar al renglón siguiente del mismo verso si la columna lo lleva ahí. El tope es el largo de la letra del verso.
2. **Casos sin sílaba:**
   - Líneas solo de acordes (intro `[G] [D]`): editables; se mueven de a un espacio, sin ajuste a sílaba, con tope en 0 y en el largo actual + 8.
   - Acordes después de la última palabra: el **final de la letra cuenta como parada** del ajuste (como hace hoy el motor); no se meten dentro de la última palabra.
   - Acordes amontonados en la misma columna real: en el modo se arrastra la **columna real**; la vista separada (`columnaPintada`) se pinta igual que en la lectura, y «◀ línea ▶» no los separa.
   - `soloCambianPosiciones` además rechaza un guardado que cambie una columna que el usuario no tocó.
3. **Rama:** se construye encima de `diagramas-cejilla` (que ya trae Básico, encabezado y cejilla) cuando esté terminada, para no pelear por `page.tsx`, la barra y `ZonaAcordes`.
4. **Salir con cambios:** el modo vive en la URL (`?editar=1`), así «atrás» primero sale del modo y se intercepta en la página con el aviso de cambios sin guardar. Recargar o cerrar la pestaña pierde los cambios no guardados (aceptado; sin diálogo del navegador). Los enlaces propios de la ficha (volver, barra inferior) se protegen con el mismo aviso.

## Piezas

- Motor puro `lib/motores/silabas.ts`: inicios de sílaba en español (reglas de silabeo: diptongos, hiatos con tilde, grupos consonánticos `pr, bl, tr, ch, ll, rr`…), con tests de palabras del repertorio.
- Motor puro `lib/motores/editar-acordes.ts`: modelo de línea editable (letra + acordes con columna), `moverAcorde`, `moverLinea`, `ajustarASilaba`, `aChordPro`, y `soloCambianPosiciones(antes, despues)`; con tests.
- UI cliente en la ficha: modo edición y barra de edición, reutilizando los componentes shadcn ya instalados.
- Acción de servidor `guardarAcordesEditados` con zod + `puede('editar_canto')` + RLS.
- Retirar el arrastre de `ZonaAcordes`.

## Fuera de alcance

Editar la letra, agregar o borrar acordes, cambiar el nombre de un acorde (eso sigue en «Corregir este acorde» o en el formulario), editar en la celebración.

## Anti-objetivos

Que se pueda mover un acorde sin querer mientras se lee o se toca; que un guardado borre trabajo de otro; que el historial se llene de una versión por acorde.

## Verificación

Tests de los motores; app corriendo a 360 px y en escritorio: entrar, mover un acorde cruzando a otro, mover una línea, deshacer, guardar (una sola versión nueva), cancelar, conflicto con otra sesión; sin scroll horizontal; con musico@ no aparece «Editar acordes».
