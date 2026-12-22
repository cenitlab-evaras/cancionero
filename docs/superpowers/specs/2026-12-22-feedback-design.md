# Comentarios con captura — diseño (aprobado 2026-12-22)

Adaptación al Cancionero del patrón `erp-mj/docs/patrones/feedback-con-captura.md`, corregida
con una crítica de impeccable (23/40 → maqueta v3). Maqueta aprobada por el dueño:
`app/.maqueta/feedback.html` (v3). En la interfaz se llama **comentario**; en el código, `feedback`.

## Para qué

Que quien usa el Cancionero diga «esto falló» o «me gustaría esto» desde la pantalla donde está,
con una captura automática de esa pantalla, y que el dueño lo revise en escritorio y lo convierta
en mejoras con un skill de Claude Code. La IA queda fuera del producto (PRD §16). Nada se mezcla
con crm-mj.

## Decisiones del dueño

- Cualquier persona **aprobada** manda comentarios; cada uno ve lo suyo; el admin ve todo.
- **Sin adjuntar archivos**: la única imagen es la captura automática de la pantalla actual.
  No quiere llenarse de archivos, spam ni virus.
- Acceso: el **avatar abre un menú** (nombre y coro · Mi perfil · Enviar comentario · y para el
  admin «Comentarios recibidos» con conteo). En la **lectura y el ensayo** (sin avatar), una fila
  «Enviar comentario» en su panel de controles.
- El admin revisa sobre todo en **escritorio** (lista + detalle + captura grande).

## Resguardos (spam, virus, espacio)

- Solo `authenticated` con `perfiles.aprobado`; **5 por persona por día** (día de
  `America/Santiago`), impuesto por la base (trigger), no solo por la UI.
- Texto 1–2.000 caracteres.
- Captura: solo **JPEG** verificado por bytes mágicos (`FF D8 FF`) en el servidor, **≤ 1 MB**,
  generada en el cliente a la resolución de la pantalla (`pixelRatio: 1`, calidad 0,8). Bucket
  privado `feedback`, carpeta = `auth.uid()`, enlaces firmados de 1 h. Sin SVG/HTML.
- Al marcar **Revisado**, la captura se borra **30 días después** (purga perezosa al abrir la
  bandeja del admin, con el cliente de servicio; sin cron). El texto queda para siempre.
- Datos personales en pantalla marcados `data-privado` salen **tapados** en la captura.

## Experiencia (maqueta v3)

1. La captura se toma **antes** de abrir el menú/panel (sin velo ni menú en la imagen). En Safari
   se toma dos veces (la primera suele salir en blanco). Si falla, el comentario sale sin imagen
   y la hoja lo dice.
2. Hoja inferior `role="dialog"`: «Enviar comentario» · «Solo lo lee el admin del Cancionero.» ·
   tira con la captura («Se borra 30 días después de revisarse», botón **Ver** → pantalla
   completa con **Quitar captura / Dejarla**) · pastillas opcionales **Algo falla / Una idea** ·
   campo etiquetado **Cuéntanos** con contador desde 1.800 · **Cancelar** y **Enviar** (acento;
   desactivado sin texto). Foco en el texto al abrir, trampa de foco, Esc/afuera cierran (con
   confirmación si hay texto), el foco vuelve al disparador; la hoja sube con el teclado
   (`visualViewport`).
3. Estados: enviando (bloqueado) · error con **Reintentar** sin perder el texto · sin conexión
   (borrador en `localStorage`) · captura fallida · «Te queda 1 comentario hoy» · tope alcanzado.
4. Enviado: aviso `role="status"` 6 s «Enviado. Verás cuando se revise.» con **Ver**.
5. **Lo que has enviado** (`/feedback`, desde el aviso y desde Mi perfil): estado Recibido /
   Revisado.
6. **Comentarios recibidos** (admin, `/feedback/recibidos`): pestañas Nuevos/Revisados con
   conteo; filtros Algo falla / Una idea / Con captura. Escritorio (≥ 1024 px): lista + detalle
   con contexto (enlace a la pantalla, misa, tono, letra, acordes, tema, equipo, tamaño, versión,
   hora exacta) + captura grande ampliable; **Marcar revisado (R)** pasa al siguiente con
   **Deshacer** 6 s; atajos ↑ ↓ R Z. Teléfono: lista → detalle.

## Enfoques considerados

1. **Propio, siguiendo el patrón del ERP (elegido).**
2. Sentry User Feedback: capturas en un tercero.
3. Widgets abiertos que mandan a GitHub Issues: el repo es público.

## Skill `revisar-feedback`

En `.claude/skills/`, sin IP, SSH ni secretos (repo público). Script
`supabase/seed/feedback-pendiente.ts` (`node --env-file=.env.local`, clave de servicio) que lista
los nuevos con contexto y baja las capturas a una carpeta temporal **fuera del repo**. El skill
clasifica Error/Idea/Duda, prioriza P1/P2/P3, busca el código y propone; no marca ni borra sin
que el dueño lo elija.

## Fuera de alcance

Responder por escrito a quien envió; adjuntar archivos; votos; integración con GitHub.
