-- =============================================================================
-- Widgets de Hoy armados con IA — tablas y RLS
-- Diseño: docs/superpowers/specs/2026-12-24-widgets-hoy-ia-design.md
--
--   · widgets: la receta (validada con zod en la action) de cada persona.
--     Cada uno ve lo suyo; los marcados `compartido` los ve todo el coro.
--     Solo el director de ese coro puede marcar `compartido`.
--   · widget_pedidos: una fila por llamada a la IA, para el tope diario
--     (10 por persona por día de America/Santiago, en un trigger).
-- =============================================================================

begin;

create table public.widgets (
  id          uuid primary key default gen_random_uuid(),
  coro_id     uuid not null references public.coros(id) on delete cascade,
  autor_id    uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  receta      jsonb not null check (octet_length(receta::text) <= 2000),
  pedido      text check (pedido is null or length(pedido) <= 300),
  compartido  boolean not null default false,
  orden       int not null default 0,
  created_at  timestamptz not null default now()
);

create index widgets_coro_autor_idx on public.widgets (coro_id, autor_id, orden);

alter table public.widgets enable row level security;

create policy widgets_select on public.widgets for select to authenticated
  using (
    puede_ver_coro(coro_id)
    and (autor_id = (select auth.uid()) or compartido)
  );

create policy widgets_insert on public.widgets for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and puede_ver_coro(coro_id)
    and (not compartido or es_director_de(coro_id))
  );

create policy widgets_update on public.widgets for update to authenticated
  using (autor_id = (select auth.uid()))
  with check (
    autor_id = (select auth.uid())
    and puede_ver_coro(coro_id)
    and (not compartido or es_director_de(coro_id))
  );

create policy widgets_delete on public.widgets for delete to authenticated
  using (autor_id = (select auth.uid()));

grant select, insert, update, delete on public.widgets to authenticated;

-- -----------------------------------------------------------------------------
create table public.widget_pedidos (
  id          bigint generated always as identity primary key,
  autor_id    uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create index widget_pedidos_autor_idx on public.widget_pedidos (autor_id, created_at desc);

alter table public.widget_pedidos enable row level security;

create policy widget_pedidos_select on public.widget_pedidos for select to authenticated
  using (autor_id = (select auth.uid()));
create policy widget_pedidos_insert on public.widget_pedidos for insert to authenticated
  with check (autor_id = (select auth.uid()));

grant select on public.widget_pedidos to authenticated;
grant insert (autor_id) on public.widget_pedidos to authenticated;

create or replace function public.widget_pedidos_tope_diario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hoy_inicio timestamptz := date_trunc('day', now() at time zone 'America/Santiago') at time zone 'America/Santiago';
  usados int;
begin
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext('widget_pedidos:' || new.autor_id::text));
  select count(*) into usados from public.widget_pedidos
    where autor_id = new.autor_id and created_at >= hoy_inicio;
  if usados >= 10 then
    raise exception 'tope_diario_widgets' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger widget_pedidos_tope before insert on public.widget_pedidos
  for each row execute function public.widget_pedidos_tope_diario();

commit;
