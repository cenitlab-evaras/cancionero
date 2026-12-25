-- =============================================================================
-- Ensayo: una celebración sin momentos fijos (2026-12-25)
--
--   · celebraciones.libre: sin los momentos de toda misa. Tiene un solo momento
--     propio y en él cabe cualquier canto. No se marcan cantos «para» ella
--     (para eso está el estado en_ensayo del canto).
--   · Ensayo: la primera celebración libre, con su momento «Cantos del ensayo».
-- =============================================================================

begin;

alter table public.celebraciones
  add column libre boolean not null default false;

comment on column public.celebraciones.libre is
  'true = sin momentos fijos: un solo momento propio, cualquier canto. No se marca ni se sugiere.';

insert into public.celebraciones (codigo, nombre, orden, libre) values
  ('ensayo', 'Ensayo', 3, true);

insert into public.momentos_liturgicos (codigo, nombre, orden, celebracion) values
  ('cantos_ensayo', 'Cantos del ensayo', 1, 'ensayo');

-- Una celebración libre no se marca ni se sugiere: lo cierra la base, no solo
-- la pantalla.
alter table public.canto_celebracion
  add constraint canto_celebracion_no_libre check (celebracion <> 'ensayo');
alter table public.sugerencia_celebracion
  add constraint sugerencia_celebracion_no_libre check (celebracion <> 'ensayo');

commit;
