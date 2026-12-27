-- =============================================================================
-- Cancioneros personales (2026-12-25)
-- Diseño: docs/superpowers/specs/2026-12-25-cancioneros-personales-design.md
--
--   · cancioneros: de una persona, atados al coro activo al crearlo. Solo el
--     dueño los escribe. Se comparten con el coro (`compartido_coro`), con
--     personas puntuales del mismo coro (`cancionero_compartido`) o por enlace
--     (`token_publico`, nulo = apagado).
--   · cancionero_cantos: lista ordenada de cantos del repertorio del coro.
--   · cantos.letra_publica: la pone el director; sin ella, el enlace público
--     no muestra la letra (PRD §18, riesgo 1).
--   · Toda lectura exige además `puede_ver_coro(coro_id)`: quien deja el coro
--     deja de ver sus cancioneros (propios o compartidos). Nada se borra.
--   · No toca las políticas de `misas`.
-- =============================================================================

begin;

create table public.cancioneros (
  id               uuid primary key default gen_random_uuid(),
  perfil_id        uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  coro_id          uuid not null references public.coros(id) on delete cascade,
  titulo           text not null check (char_length(titulo) between 1 and 80),
  compartido_coro  boolean not null default false,
  token_publico    text unique check (token_publico ~ '^[A-Za-z0-9_-]{22,}$'),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, coro_id)
);

create index cancioneros_perfil_idx on public.cancioneros (perfil_id, coro_id);
create index cancioneros_coro_compartido_idx on public.cancioneros (coro_id) where compartido_coro;

comment on column public.cancioneros.token_publico is
  'Enlace público (/c/[token]). Nulo = apagado. Revocar = borrar el token.';

create table public.cancionero_cantos (
  id             uuid primary key default gen_random_uuid(),
  cancionero_id  uuid not null,
  coro_id        uuid not null,
  canto_id       uuid not null,
  orden          int not null,
  transposicion  smallint check (transposicion between -11 and 11),
  rotulo         text check (char_length(rotulo) <= 40),
  -- La foránea compuesta obliga a que el canto sea del mismo coro que el cancionero.
  foreign key (cancionero_id, coro_id) references public.cancioneros(id, coro_id) on delete cascade,
  foreign key (canto_id, coro_id) references public.cantos(id, coro_id) on delete cascade,
  -- Diferida: reordenar se hace en una transacción sin choques intermedios.
  constraint cancionero_cantos_orden_uk unique (cancionero_id, orden) deferrable initially deferred
);

create index cancionero_cantos_canto_idx on public.cancionero_cantos (canto_id);

create table public.cancionero_compartido (
  cancionero_id  uuid not null references public.cancioneros(id) on delete cascade,
  perfil_id      uuid not null references public.perfiles(id) on delete cascade,
  primary key (cancionero_id, perfil_id)
);

create index cancionero_compartido_perfil_idx on public.cancionero_compartido (perfil_id);

alter table public.cantos
  add column letra_publica boolean not null default false;

comment on column public.cantos.letra_publica is
  'La marca el director. Solo con ella el enlace público de un cancionero muestra la letra (nunca acordes).';

-- -----------------------------------------------------------------------------
-- Helpers. `security definer` para que las políticas de las tres tablas se
-- consulten entre sí sin recursión.
-- -----------------------------------------------------------------------------
create or replace function public.puede_leer_cancionero(p uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.cancioneros c
     where c.id = p
       and public.puede_ver_coro(c.coro_id)
       and (
         c.perfil_id = auth.uid()
         or c.compartido_coro
         or exists (
           select 1 from public.cancionero_compartido s
            where s.cancionero_id = c.id and s.perfil_id = auth.uid()
         )
       )
  )
$$;

-- Compartir por nombre: el cancionero es de quien comparte y el destino está en
-- el mismo coro. Solo responde sobre cancioneros propios: no sirve para
-- averiguar en qué coro está alguien.
create or replace function public.puede_compartir_cancionero(p_cancionero uuid, p_perfil uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.cancioneros c
      join public.coro_acceso a on a.coro_id = c.coro_id and a.perfil_id = p_perfil
      join public.perfiles d on d.id = p_perfil and d.aprobado
     where c.id = p_cancionero
       and c.perfil_id = auth.uid()
       and public.puede_ver_coro(c.coro_id)
  )
$$;

revoke all on function public.puede_leer_cancionero(uuid) from public, anon;
grant execute on function public.puede_leer_cancionero(uuid) to authenticated;
revoke all on function public.puede_compartir_cancionero(uuid, uuid) from public, anon;
grant execute on function public.puede_compartir_cancionero(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.cancioneros enable row level security;

-- La rama del dueño va en línea, además del helper: en un `insert … returning`
-- la fila nueva todavía no es visible para la consulta del helper (`stable`
-- usa la foto del inicio de la sentencia), y el insert fallaría.
create policy cancioneros_select on public.cancioneros for select to authenticated
  using (
    (perfil_id = (select auth.uid()) and public.puede_ver_coro(coro_id))
    or public.puede_leer_cancionero(id)
  );
create policy cancioneros_insert on public.cancioneros for insert to authenticated
  with check (perfil_id = (select auth.uid()) and public.puede_ver_coro(coro_id));
create policy cancioneros_update on public.cancioneros for update to authenticated
  using (perfil_id = (select auth.uid()) and public.puede_ver_coro(coro_id))
  with check (perfil_id = (select auth.uid()) and public.puede_ver_coro(coro_id));
create policy cancioneros_delete on public.cancioneros for delete to authenticated
  using (perfil_id = (select auth.uid()) and public.puede_ver_coro(coro_id));

-- Ni el dueño ni el coro cambian después de creado.
grant select, insert, delete on public.cancioneros to authenticated;
revoke update on public.cancioneros from authenticated;
grant update (titulo, compartido_coro, token_publico, updated_at) on public.cancioneros to authenticated;

alter table public.cancionero_cantos enable row level security;

create policy cancionero_cantos_select on public.cancionero_cantos for select to authenticated
  using (public.puede_leer_cancionero(cancionero_id));
create policy cancionero_cantos_insert on public.cancionero_cantos for insert to authenticated
  with check (
    public.puede_ver_coro(coro_id)
    and exists (select 1 from public.cancioneros c
                 where c.id = cancionero_id and c.perfil_id = (select auth.uid()))
  );
create policy cancionero_cantos_update on public.cancionero_cantos for update to authenticated
  using (
    exists (select 1 from public.cancioneros c
             where c.id = cancionero_id and c.perfil_id = (select auth.uid()))
  )
  with check (
    public.puede_ver_coro(coro_id)
    and exists (select 1 from public.cancioneros c
                 where c.id = cancionero_id and c.perfil_id = (select auth.uid()))
  );
create policy cancionero_cantos_delete on public.cancionero_cantos for delete to authenticated
  using (
    exists (select 1 from public.cancioneros c
             where c.id = cancionero_id and c.perfil_id = (select auth.uid()))
  );

grant select, insert, update, delete on public.cancionero_cantos to authenticated;

alter table public.cancionero_compartido enable row level security;

create policy cancionero_compartido_select on public.cancionero_compartido for select to authenticated
  using (
    perfil_id = (select auth.uid())
    or exists (select 1 from public.cancioneros c
                where c.id = cancionero_id and c.perfil_id = (select auth.uid()))
  );
create policy cancionero_compartido_insert on public.cancionero_compartido for insert to authenticated
  with check (public.puede_compartir_cancionero(cancionero_id, perfil_id));
create policy cancionero_compartido_delete on public.cancionero_compartido for delete to authenticated
  using (
    exists (select 1 from public.cancioneros c
             where c.id = cancionero_id and c.perfil_id = (select auth.uid()))
  );

grant select, insert, delete on public.cancionero_compartido to authenticated;
revoke update on public.cancionero_compartido from authenticated;

-- -----------------------------------------------------------------------------
-- Moderación: el director saca del coro un cancionero indebido. No lo borra ni
-- lo edita; sigue siendo de su dueño.
-- -----------------------------------------------------------------------------
create or replace function public.dejar_de_compartir_cancionero(p uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_coro uuid;
begin
  select coro_id into v_coro from public.cancioneros where id = p;
  if v_coro is null or not public.es_director_de(v_coro) then
    raise exception 'Solo el director de este coro puede dejar de compartir un cancionero';
  end if;
  update public.cancioneros set compartido_coro = false, updated_at = now() where id = p;
end;
$$;

revoke all on function public.dejar_de_compartir_cancionero(uuid) from public, anon;
grant execute on function public.dejar_de_compartir_cancionero(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Con quién se puede compartir por nombre: las personas aprobadas del coro del
-- cancionero, menos el dueño. Solo responde al dueño de un cancionero propio
-- (un miembro no puede listar `coro_acceso` de otros por la RLS). Devuelve el
-- nombre o, si no tiene, la parte del correo antes de la arroba (nunca el
-- correo entero).
-- -----------------------------------------------------------------------------
create or replace function public.miembros_para_compartir(p_cancionero uuid)
returns table (perfil_id uuid, nombre text)
language sql stable security definer set search_path = public as $$
  select d.id, coalesce(nullif(btrim(d.nombre), ''), split_part(d.email, '@', 1))
    from public.cancioneros c
    join public.coro_acceso a on a.coro_id = c.coro_id
    join public.perfiles d on d.id = a.perfil_id and d.aprobado and d.rol <> 'externo'
   where c.id = p_cancionero
     and c.perfil_id = auth.uid()
     and public.puede_ver_coro(c.coro_id)
     and d.id <> auth.uid()
   order by 2
$$;

revoke all on function public.miembros_para_compartir(uuid) from public, anon;
grant execute on function public.miembros_para_compartir(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- La letra sola de un cifrado ChordPro: sin acordes `[...]`, sin líneas que son
-- solo una directiva `{...}`, espacios colapsados, a lo más una línea en blanco
-- entre estrofas. Los acordes se quitan AQUÍ y no en la página: la función
-- pública la puede llamar cualquiera con el token.
-- -----------------------------------------------------------------------------
create or replace function public.letra_de_cifrado(p text)
returns text
language sql immutable set search_path = public as $$
  select nullif(
           btrim(regexp_replace(string_agg(linea, E'\n' order by n), E'\n{3,}', E'\n\n', 'g'), E' \n'),
           '')
    from (
      select n, btrim(regexp_replace(regexp_replace(l, '\[[^]]*\]', '', 'g'), '[ \t]+', ' ', 'g')) as linea
        from unnest(string_to_array(replace(p, E'\r', ''), E'\n')) with ordinality as t(l, n)
       where l !~ '^\s*\{[^}]*\}\s*$'
    ) s
$$;

revoke all on function public.letra_de_cifrado(text) from public, anon;

-- -----------------------------------------------------------------------------
-- Enlace público, sin sesión: el programa y solo las letras permitidas (sin
-- acordes). Sin ids
-- ni nombres de personas. Si el dueño ya no está en el coro, el enlace se apaga
-- (se mira el vínculo del dueño, no el de quien abre el enlace).
-- -----------------------------------------------------------------------------
create or replace function public.cancionero_publico(p_token text)
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'titulo', c.titulo,
    'cantos', coalesce((
      select json_agg(json_build_object(
               'titulo', k.titulo,
               'rotulo', cc.rotulo,
               'letra_publica', k.letra_publica,
               'archivado', k.estado = 'archivado',
               'letra', case when k.letra_publica and k.estado <> 'archivado'
                             then public.letra_de_cifrado(k.cifrado) end
             ) order by cc.orden)
        from public.cancionero_cantos cc
        join public.cantos k on k.id = cc.canto_id and k.coro_id = cc.coro_id
       where cc.cancionero_id = c.id
    ), '[]'::json)
  )
  from public.cancioneros c
  join public.perfiles d on d.id = c.perfil_id and d.aprobado
  where c.token_publico = p_token
    and (
      d.rol = 'admin'
      or exists (select 1 from public.coro_acceso a
                  where a.perfil_id = c.perfil_id and a.coro_id = c.coro_id)
    )
$$;

revoke all on function public.cancionero_publico(text) from public;
grant execute on function public.cancionero_publico(text) to anon, authenticated;

commit;
