-- Dos columnas en la lectura (docs/superpowers/specs/2026-12-25-lectura-acordesweb-design.md §3).
--
-- Cuántas columnas usa esta PERSONA para leer en una pantalla ancha (≥ 1024 px):
-- 1 o 2. Es de la persona y vale en todo el repertorio, igual que el tamaño de
-- letra, así que va en `preferencias_perfil` y no en `preferencias_lectura`
-- (que es por canto: obligaría a elegirlo en cada canto). En el teléfono la
-- lectura es siempre de una columna, guarde lo que guarde.
--
-- Sin políticas nuevas: `preferencias_perfil` ya tiene RLS activa y cada uno
-- lee y escribe solo su fila (perfil_id = auth.uid()); ni el director ni el
-- admin ven la de otro. La columna nueva queda bajo esas mismas políticas; los
-- casos están en supabase/seed/verificar-rls.ts.

alter table public.preferencias_perfil
  add column columnas smallint not null default 1
    constraint preferencias_perfil_columnas_rango check (columnas in (1, 2));

comment on column public.preferencias_perfil.columnas is
  'Columnas de la lectura en pantallas anchas (1 o 2). De la persona, en todo el repertorio.';
