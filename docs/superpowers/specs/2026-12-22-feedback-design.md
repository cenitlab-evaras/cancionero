# Feedback con captura — diseño corto (aprobado 2026-12-22)

Adaptación al Cancionero del patrón `erp-mj/docs/patrones/feedback-con-captura.md` (ERP Mod
Journey). Lo que no se cambia se toma tal cual del patrón; acá van solo las diferencias.

## Para qué

Que quien usa el Cancionero pueda decir «esto falló» o «me gustaría esto», con una captura, y
que el dueño lo lea, lo marque revisado y lo convierta en mejoras con un skill de Claude Code. La
IA queda fuera del producto (PRD §16).

## Decidido

- **Quién manda:** cualquier persona aprobada (`perfiles.aprobado`). Cada uno ve lo suyo; el admin
  ve todo, con autor, y lo marca Revisado. Nada se borra (ni filas ni imágenes). RLS, no solo UI.
- **Dónde (opción A, elegida por el dueño):** una fila «Enviar feedback» en **Mi perfil**
  (`/mi-perfil`) que lleva a `/feedback`. La cabecera no cambia.
- **Captura:** opcional, elegida desde la galería/cámara (`input type=file accept="image/*"`) o
  pegada con ⌘V/Ctrl+V. **Sin captura automática** ni `html-to-image`: desde Mi perfil
  fotografiaría Mi perfil, no la pantalla del problema. El campo `ruta` del patrón no se usa
  (no hay pantalla de origen) y no se crea.
- **Almacenamiento:** bucket privado `feedback`, carpeta = `auth.uid()`, 10 MB, imágenes
  (png/jpeg/webp/heic/gif); enlaces firmados de 1 hora. Sin update ni delete.
- **Skill `revisar-feedback`** en `.claude/skills/`, sin IP, SSH ni secretos (el repo es
  público): lee con un script `node --env-file=.env.local` que usa la clave de servicio para
  listar los `nuevo` y bajar las capturas a una carpeta temporal fuera del repo. Clasifica
  Error / Idea / Duda, prioriza P1/P2/P3, busca el código, propone; no marca ni borra sin que
  el dueño lo elija.

## Enfoques considerados

1. **Propio, siguiendo el patrón del ERP (elegido).** Datos en el Supabase del Cancionero.
2. Sentry User Feedback: capturas en un tercero.
3. Widgets abiertos que mandan a GitHub Issues (FasterFixes, BugDrop): el repo es público y las
   capturas traen nombres de personas y coros.

## Adaptaciones de forma (mías)

- Esquema `public`; «del equipo» = `exists (select 1 from perfiles where id = auth.uid() and aprobado)`.
- Sin shadcn: componentes y tokens propios (`DESIGN.md`; acento solo para acordes), 360 px, 44 px
  de toque, UI tuteando.
- Motor puro `lib/motores/feedback.ts` (validación) con test; casos en `verificar-rls.ts`.
- Límite de cuerpo de server actions ampliado para la imagen (según la doc de Next 16 del
  proyecto).
