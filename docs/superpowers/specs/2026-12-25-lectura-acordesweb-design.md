# Lectura: reportar error, audio/video, dos columnas e imprimir

Fecha: 2026-12-25 · Estado: aprobado (el dueño dijo «sí» a las cuatro y decidió lo pendiente)
Inspiración: AcordesWeb (`diseno/inspiracion/2026-12-25-acordesweb-lectura.png`) y Coro Misión País.

Las cuatro viven en la barra de lectura C (`app/componentes/barra-lectura-escenario.tsx`) y respetan
lo que ya está: tono, «Básico» y cejilla se aplican igual en pantalla, en dos columnas y al imprimir.

## 1. Reportar un error en el canto

- Entrada: «⋯» → **«Reportar un error»**, para todo el que lee el canto.
- Reutiliza la hoja de comentarios que ya existe (`app/componentes/feedback/hoja-feedback.tsx`),
  con tipo «falla» ya marcado y el canto como contexto (título, id, tono que se estaba mirando).
  Llega a la bandeja que ya existe (`/feedback/recibidos`), sin tabla nueva.
- Texto de ayuda: «¿Un acorde mal, una estrofa que falta, la letra distinta?». Captura opcional,
  como hoy.
- En la bandeja, el reporte trae el enlace directo al canto.

## 2. Audio o video de referencia

- Un **enlace** por canto (YouTube, Spotify o similar) que el director pega al editar el canto.
  Nada se sube ni se guarda como archivo: solo la URL.
- En la lectura: pestaña o botón **«Escuchar»** que abre el enlace (en YouTube, reproductor
  incrustado debajo del título, plegable; si no, se abre fuera).
- Columna nueva `cantos.referencia_url text null` (validada https, ≤ 500), bajo la política de
  `cantos_update` que ya existe (solo el director del coro o el admin). Se crea en producción
  ANTES del código, como la cejilla.

## 3. Dos columnas

- Solo en pantallas anchas (≥ 1024 px). En el menú «Aa»: **«Columnas: 1 · 2»**.
- Las estrofas no se cortan entre columnas (`break-inside: avoid`); el avance automático se apaga
  en dos columnas (no hay hacia dónde desplazar) o salta por columna.
- Se recuerda por persona en `preferencias_lectura`, igual que el tamaño de letra.

## 4. Imprimir

- «⋯» → **«Imprimir»** (`window.print()`).
- Hoja de impresión propia: fondo blanco, sin barra ni navegación, título, tono y cejilla arriba,
  acordes en negrita, una o dos columnas según lo elegido, estrofas que no se cortan entre páginas.
- Imprime exactamente lo que se ve: tono transpuesto, «Básico», cejilla, Letra sola si está en
  la pestaña Letra.
- Bonus sin costo: «Guardar como PDF» del navegador.

## Orden sugerido

Imprimir y Reportar (bajo esfuerzo, sin base) → Dos columnas (una columna en preferencias) →
Audio/video (columna en cantos + campo en el editor).

## Decisiones pendientes del dueño

1. ~~Audio/video: ¿solo enlace o también subir audio?~~ **Decidido 2026-12-25: solo enlace.**
2. ~~Reportar error: ¿todo el coro o solo músicos y directores?~~ **Decidido 2026-12-25: todo el coro.**
