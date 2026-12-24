-- =============================================================================
-- Celebraciones: Matrimonio y Bautizo (2026-12-24)
-- Diseño: docs/superpowers/specs/2026-12-24-celebraciones-design.md
--
--   · celebraciones: catálogo global (solo el admin lo edita).
--   · momentos_liturgicos.celebracion: momentos propios de una celebración
--     (nulo = momento de toda misa). El orden se multiplica por 10 para que
--     los propios queden intercalados.
--   · misas.tipo_celebracion: nulo = misa de siempre.
--   · canto_celebracion: la marca aprobada (la pone el director).
--   · sugerencia_celebracion: cualquiera del coro sugiere; el director aprueba
--     con `aprobar_celebracion` (una sola transacción) o descarta.
-- =============================================================================

begin;

create table public.celebraciones (
  codigo  text primary key check (codigo ~ '^[a-z_]{2,30}$'),
  nombre  text not null,
  orden   int not null unique
);

alter table public.celebraciones enable row level security;
create policy celebraciones_select on public.celebraciones for select using (public.es_interno());
create policy celebraciones_write on public.celebraciones for all
  using (public.es_admin()) with check (public.es_admin());

insert into public.celebraciones (codigo, nombre, orden) values
  ('matrimonio', 'Matrimonio', 1),
  ('bautizo', 'Bautizo', 2);

-- -----------------------------------------------------------------------------
-- Momentos propios. Primero se abre espacio en el orden (único: en dos pasos).
-- -----------------------------------------------------------------------------
update public.momentos_liturgicos set orden = orden + 1000;
update public.momentos_liturgicos set orden = (orden - 1000) * 10;

alter table public.momentos_liturgicos
  add column celebracion text references public.celebraciones(codigo);

comment on column public.momentos_liturgicos.celebracion is
  'Nulo = momento de toda misa. Con valor = solo aparece en misas de esa celebración.';

insert into public.momentos_liturgicos (codigo, nombre, orden, celebracion) values
  ('entrada_novios', 'Entrada de los novios', 5, 'matrimonio'),
  ('rito_agua', 'Rito del agua', 45, 'bautizo'),
  ('entrega_luz', 'Entrega de la luz', 46, 'bautizo'),
  ('firma_novios', 'Firma de los novios', 95, 'matrimonio'),
  ('salida_novios', 'Salida de los novios', 125, 'matrimonio');

-- -----------------------------------------------------------------------------
alter table public.misas
  add column tipo_celebracion text references public.celebraciones(codigo);

comment on column public.misas.tipo_celebracion is
  'Nulo = misa de siempre. No confundir con `celebracion` (texto del día litúrgico).';

-- -----------------------------------------------------------------------------
-- La marca aprobada.
-- -----------------------------------------------------------------------------
create table public.canto_celebracion (
  canto_id    uuid not null,
  celebracion text not null references public.celebraciones(codigo),
  coro_id     uuid not null,
  created_at  timestamptz not null default now(),
  primary key (canto_id, celebracion),
  foreign key (canto_id, coro_id) references public.cantos(id, coro_id) on delete cascade
);

create index canto_celebracion_coro_idx on public.canto_celebracion (coro_id, celebracion);

alter table public.canto_celebracion enable row level security;
create policy canto_celebracion_select on public.canto_celebracion for select
  using (public.puede_ver_coro(coro_id));
create policy canto_celebracion_insert on public.canto_celebracion for insert
  with check (public.es_director_de(coro_id));
create policy canto_celebracion_delete on public.canto_celebracion for delete
  using (public.es_director_de(coro_id));

-- -----------------------------------------------------------------------------
-- Las sugerencias.
-- -----------------------------------------------------------------------------
create table public.sugerencia_celebracion (
  id          uuid primary key default gen_random_uuid(),
  perfil_id   uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  canto_id    uuid not null,
  celebracion text not null references public.celebraciones(codigo),
  coro_id     uuid not null,
  nota        text check (nota is null or length(nota) <= 300),
  created_at  timestamptz not null default now(),
  unique (perfil_id, canto_id, celebracion),
  foreign key (canto_id, coro_id) references public.cantos(id, coro_id) on delete cascade
);

create index sugerencia_celebracion_coro_idx on public.sugerencia_celebracion (coro_id, created_at desc);

alter table public.sugerencia_celebracion enable row level security;
create policy sugerencia_celebracion_select on public.sugerencia_celebracion for select
  using (perfil_id = (select auth.uid()) or public.es_director_de(coro_id));
create policy sugerencia_celebracion_insert on public.sugerencia_celebracion for insert
  with check (perfil_id = (select auth.uid()) and public.puede_ver_coro(coro_id));
create policy sugerencia_celebracion_delete on public.sugerencia_celebracion for delete
  using (perfil_id = (select auth.uid()) or public.es_director_de(coro_id));

revoke update on public.sugerencia_celebracion from authenticated;

-- Aprobar: marca el canto y limpia sus sugerencias, en una transacción.
create or replace function public.aprobar_celebracion(p_canto uuid, p_celebracion text)
returns void language plpgsql security invoker set search_path = public as $$
declare v_coro uuid;
begin
  select coro_id into v_coro from public.cantos where id = p_canto;
  if v_coro is null or not public.es_director_de(v_coro) then
    raise exception 'Solo el director de este coro aprueba celebraciones';
  end if;
  insert into public.canto_celebracion (canto_id, celebracion, coro_id)
  values (p_canto, p_celebracion, v_coro)
  on conflict do nothing;
  delete from public.sugerencia_celebracion
   where canto_id = p_canto and celebracion = p_celebracion;
end;
$$;

grant execute on function public.aprobar_celebracion(uuid, text) to authenticated;

commit;
