-- 2026-11-25 · Favoritas personales.
--
-- Una tabla puente por persona y canto. Cada uno ve y escribe solo las suyas;
-- la inserción exige que el canto sea visible por la RLS de `cantos`, así que
-- no se puede anclar un canto de otro coro ni uno archivado. No hay `update`:
-- no hay nada que actualizar, se ancla o se suelta.

create table public.canto_favorito (
  perfil_id  uuid not null references public.perfiles(id) on delete cascade,
  canto_id   uuid not null references public.cantos(id)   on delete cascade,
  created_at timestamptz not null default now(),
  primary key (perfil_id, canto_id)
);

create index if not exists canto_favorito_perfil_idx
  on public.canto_favorito (perfil_id, created_at desc);

alter table public.canto_favorito enable row level security;

create policy canto_favorito_select on public.canto_favorito
  for select using (perfil_id = auth.uid());

create policy canto_favorito_insert on public.canto_favorito
  for insert with check (
    perfil_id = auth.uid()
    and exists (select 1 from public.cantos c where c.id = canto_id)
  );

create policy canto_favorito_delete on public.canto_favorito
  for delete using (perfil_id = auth.uid());

comment on table public.canto_favorito is
  'Favoritas personales de un canto (2026-11-25). Cada uno ve y escribe solo las suyas; la inserción exige que el canto sea visible por la RLS de cantos.';
