-- =============================================================================
-- Compartir un canto o una misa con un enlace público (2026-12-27).
--
-- Plan de mejora tras el benchmark, paso 2. Decisiones del dueño:
--   · El enlace muestra la letra Y los acordes (a diferencia del enlace de los
--     cancioneros, que solo muestra letra con `letra_publica`).
--   · Solo el director del coro (o el admin) lo abre, lo ve y lo apaga.
--   · Canto suelto y misa armada.
--
-- El token NO va como columna de `cantos`/`misas`: esas filas las lee todo el
-- coro, y cualquier miembro vería el token y podría repartirlo. Vive en su
-- propia tabla, que solo el director lee y escribe. Revocar = borrar la fila.
-- Lo público pasa solo por dos funciones `security definer` que devuelven lo
-- justo para leer, sin ids ni nombres de personas.
-- =============================================================================

begin;

create table public.enlaces_publicos (
  id         uuid primary key default gen_random_uuid(),
  coro_id    uuid not null references public.coros(id) on delete cascade,
  canto_id   uuid references public.cantos(id) on delete cascade,
  misa_id    uuid references public.misas(id) on delete cascade,
  token      text not null unique check (token ~ '^[A-Za-z0-9_-]{22,}$'),
  creado_por uuid references public.perfiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  -- Un enlace es de un canto O de una misa, nunca de los dos ni de ninguno.
  check ((canto_id is null) <> (misa_id is null))
);

-- Un solo enlace vivo por canto y por misa: abrirlo otra vez devuelve el mismo.
create unique index enlaces_publicos_canto on public.enlaces_publicos (canto_id) where canto_id is not null;
create unique index enlaces_publicos_misa on public.enlaces_publicos (misa_id) where misa_id is not null;

comment on table public.enlaces_publicos is
  'Enlaces públicos (/compartido/canto|misa/[token]) con letra y acordes. Solo el director los ve y los maneja.';

alter table public.enlaces_publicos enable row level security;

create policy enlaces_publicos_select on public.enlaces_publicos for select to authenticated
  using (public.es_director_de(coro_id));

-- El coro de la fila tiene que ser el del canto o la misa: sin esto, un
-- director podría abrir un canto de otro coro poniendo su propio coro_id.
create policy enlaces_publicos_insert on public.enlaces_publicos for insert to authenticated
  with check (
    public.es_director_de(coro_id)
    and (
      (canto_id is not null and exists (
         select 1 from public.cantos k where k.id = canto_id and k.coro_id = enlaces_publicos.coro_id))
      or
      (misa_id is not null and exists (
         select 1 from public.misas m where m.id = misa_id and m.coro_id = enlaces_publicos.coro_id))
    )
  );

create policy enlaces_publicos_delete on public.enlaces_publicos for delete to authenticated
  using (public.es_director_de(coro_id));

grant select, insert, delete on public.enlaces_publicos to authenticated;

-- -----------------------------------------------------------------------------
-- Un canto por su enlace. Archivado = el enlace se apaga solo.
-- -----------------------------------------------------------------------------
create or replace function public.canto_publico(p_token text)
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'titulo', k.titulo,
    'autor', a.nombre,
    'tonalidad', k.tonalidad_original,
    'cejilla', k.cejilla,
    'cifrado', k.cifrado
  )
  from public.enlaces_publicos e
  join public.cantos k on k.id = e.canto_id and k.coro_id = e.coro_id
  left join public.autores a on a.id = k.autor_id
  where e.token = p_token
    and k.estado <> 'archivado'
$$;

revoke all on function public.canto_publico(text) from public;
grant execute on function public.canto_publico(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Una misa por su enlace: nombre, fecha, lugar y sus cantos en orden, cada uno
-- con su momento, el tono que fijó el director (`transposicion`) y el cifrado.
-- Los cantos archivados se nombran sin cifrado. Una misa archivada no se
-- comparte.
-- -----------------------------------------------------------------------------
create or replace function public.misa_publica(p_token text)
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'nombre', m.nombre,
    'fecha', m.fecha,
    'lugar', m.lugar,
    'cantos', coalesce((
      select json_agg(json_build_object(
               'momento', ml.nombre,
               'titulo', k.titulo,
               'tonalidad', k.tonalidad_original,
               'cejilla', k.cejilla,
               'transposicion', mc.transposicion,
               'cifrado', case when k.estado <> 'archivado' then k.cifrado end
             ) order by ml.orden, mc.orden)
        from public.misa_cantos mc
        join public.cantos k on k.id = mc.canto_id and k.coro_id = mc.coro_id
        join public.momentos_liturgicos ml on ml.id = mc.momento_id
       where mc.misa_id = m.id
    ), '[]'::json)
  )
  from public.enlaces_publicos e
  join public.misas m on m.id = e.misa_id and m.coro_id = e.coro_id
  where e.token = p_token
    and not m.archivada
$$;

revoke all on function public.misa_publica(text) from public;
grant execute on function public.misa_publica(text) to anon, authenticated;

commit;
