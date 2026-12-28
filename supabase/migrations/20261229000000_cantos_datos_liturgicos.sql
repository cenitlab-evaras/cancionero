-- =============================================================================
-- Paso 4 del plan de mejora (2026-12-28): datos litúrgicos de cada canto.
--
-- Tres listas que sirven para ordenar las sugerencias del armador según la
-- fecha de la misa (motor `lib/motores/tiempo-liturgico.ts`):
--   · tiempos   — en qué tiempo litúrgico calza el canto. Vacía = cualquiera.
--   · ocasiones — un tema o celebración: mariano, eucaristía, difuntos…
--   · citas     — citas bíblicas en el formato del leccionario («Jn 6,68»).
--
-- Aditiva: columnas nuevas con lista vacía por defecto. No toca la RLS: las
-- políticas de `cantos` ya deciden quién lee y quién edita la fila. Cargarlas
-- no dispara el versionado, que solo mira el cifrado.
-- Primera carga: los cantos que Material de Coro Misión País declara, con el
-- «sí» del dueño (2026-12-28).
-- =============================================================================

alter table public.cantos
  add column if not exists tiempos text[] not null default '{}',
  add column if not exists ocasiones text[] not null default '{}',
  add column if not exists citas text[] not null default '{}';

alter table public.cantos drop constraint if exists cantos_tiempos_validos;
alter table public.cantos add constraint cantos_tiempos_validos
  check (tiempos <@ array['adviento', 'navidad', 'cuaresma', 'triduo', 'pascua', 'ordinario']::text[]);

alter table public.cantos drop constraint if exists cantos_ocasiones_validas;
alter table public.cantos add constraint cantos_ocasiones_validas
  check (ocasiones <@ array[
    'mariano', 'eucaristia', 'trinidad', 'sagrado_corazon', 'cristo_rey', 'san_jose',
    'misiones', 'patria', 'santos', 'difuntos', 'matrimonio', 'secuencia'
  ]::text[]);

comment on column public.cantos.tiempos is 'Paso 4. Tiempos litúrgicos en que calza; vacía = cualquiera.';
comment on column public.cantos.ocasiones is 'Paso 4. Temas o celebraciones: mariano, eucaristia, difuntos…';
comment on column public.cantos.citas is 'Paso 4. Citas bíblicas, formato «Jn 6,68».';
