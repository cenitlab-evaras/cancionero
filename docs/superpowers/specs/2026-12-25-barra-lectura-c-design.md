# Barra de lectura C — diseño (2026-12-25)

## Por qué

El dueño mandó una captura del panel de controles de la lectura del canto (tono, C·D·E, tema,
lápiz, «CELEBRACIONES» con chips, «Enviar comentario», y abajo ▶ · Aa · Acordes · ⌃) y dijo que
«se ve muy mal». Se le mostraron tres maquetas y eligió la **C · Barra con desplegables**.
La maqueta vive en `.maqueta/controles-lectura/src/App.tsx` (función `C`) del árbol principal:
`/System/Volumes/Data/www/personal/open-chord/app/.maqueta/controles-lectura/src/App.tsx`.

## Qué es

El panel que se despliega desaparece. En su lugar, **una sola barra fija abajo** con cuatro botones;
cada uno abre su desplegable **hacia arriba** (Popover):

1. **`F# ▾`** (el tono actual en ámbar): tono −/+, el texto «+2 · original E» o «Tono original»,
   y «Volver a la original» cuando hay transposición. Con una celebración que permite fijar el tono,
   se conservan los textos actuales («Bajar el tono de la celebración», etc.).
2. **`T`** (letra): tamaño en tres botones Aa (los presets actuales), interruptor de acordes,
   notación «C D E / Do Re Mi».
3. **`▶ 6`** (avance; ámbar lleno): play/pausa y la barra de velocidad con su número.
4. **`⋯`**: «Sirve para» (Matrimonio / Bautizo, el mismo comportamiento de sugerir/marcar de hoy),
   «Editar el canto» (solo quien hoy lo ve), «Enviar comentario», «Cambiar el tema».

La opción elegida en un grupo se marca en **marfil** (fondo texto, letra fondo), no en ámbar:
el ámbar queda para el tono, los acordes y la acción principal.

## Decisiones del dueño

- Dirección C.
- **Se instala shadcn en la app** (no componentes propios).
- Se hace **ahora, en paralelo** a los cancioneros, en la rama `barra-lectura-c` (árbol aparte).

## Restricciones

- **Paridad total**: todo lo que hace hoy el panel y la barra se sigue pudiendo hacer, con el mismo
  comportamiento y los mismos permisos. Nada se pierde (incluido lo que no salga en la captura:
  revisar `controles.tsx`, `panel-lectura.tsx` y `barra-lectura-escenario.tsx`).
- Vale para la lectura del repertorio (`/repertorio/[cantoId]`) y la de una celebración
  (`/misas/[id]/[filaId]`), que hoy comparten `BarraLecturaEscenario`.
- shadcn se adapta a los tokens de `app/globals.css` y a sus **tres temas** (oscuro por defecto,
  `data-tema="claro"`, `data-tema="alto"`): las variables de shadcn apuntan a los tokens existentes,
  no a colores nuevos. Nada visible fuera de la lectura cambia de aspecto.
- Íconos: los de `app/componentes/iconos.tsx`, no lucide (salvo que falte uno).
- Táctil: botones de al menos 44 px. 360 px sin scroll horizontal. Los desplegables no se salen
  de la pantalla a 360 px.
- Accesibilidad: cada botón con nombre accesible; los desplegables se cierran con Escape y al tocar
  fuera; el foco vuelve al botón.
- Reglas del `CLAUDE.md` (motores puros con test si aparece lógica nueva; UI en español, tuteando).

## Fuera de alcance

- Rediseñar la letra, la cabecera o el resto de la pantalla.
- Cambiar el comportamiento de tono, avance, tamaño o celebraciones.
