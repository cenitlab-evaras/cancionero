-- Acordes básicos (docs/superpowers/specs/2026-12-25-acordes-basicos-design.md).
--
-- Bandera por persona y por canto, en la misma fila que la transposición: la
-- simplificación se aplica al leer (`basico(transponer(cifrado, n))`) y el
-- cifrado guardado no cambia. No es un valor derivado: es lo que la persona
-- eligió.
--
-- Sin políticas nuevas: `preferencias_lectura` ya tiene RLS activa y cada uno
-- lee y escribe solo su fila (perfil_id = auth.uid()). La columna nueva queda
-- bajo esas mismas políticas.

alter table public.preferencias_lectura
  add column basico boolean not null default false;
