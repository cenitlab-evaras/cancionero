-- =============================================================================
-- Invitación personal por QR (2026-12-24)
--
-- El director arma un QR para UNA persona (con su nombre). Quien lo escanea
-- crea su cuenta (o entra con la suya) y queda como miembro aprobado del coro.
--
--   · Un solo uso, vence a los 7 días, el director lo puede anular.
--   · Solo miembros: los directores siguen siendo invitación del admin.
--   · El token viaja en el QR; la base guarda solo su SHA-256.
--   · Ver el QR (`invitacion_qr_publica`) se puede sin sesión: devuelve solo
--     el nombre del coro y el de la persona. Aceptarlo exige sesión.
-- =============================================================================

begin;

create table public.invitacion_qr (
  id          uuid primary key default gen_random_uuid(),
  coro_id     uuid not null references public.coros(id) on delete cascade,
  nombre      text not null check (length(trim(nombre)) between 1 and 80),
  token_hash  text not null unique,
  creada_por  uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  expira_en   timestamptz not null,
  usada_en    timestamptz,
  usada_por   uuid references public.perfiles(id) on delete set null,
  anulada_en  timestamptz,
  created_at  timestamptz not null default now()
);

create index invitacion_qr_coro_idx on public.invitacion_qr (coro_id, created_at desc);

alter table public.invitacion_qr enable row level security;

-- El director del coro (y el admin) ven y gestionan los QR de ese coro.
create policy invitacion_qr_select on public.invitacion_qr for select to authenticated
  using (es_admin() or es_director_de(coro_id));

create policy invitacion_qr_insert on public.invitacion_qr for insert to authenticated
  with check (
    es_director_de(coro_id)
    and creada_por = (select auth.uid())
    and usada_en is null and usada_por is null and anulada_en is null
    and expira_en <= now() + interval '8 days'
  );

-- Solo anular: las columnas de uso las escribe la función de aceptar.
create policy invitacion_qr_update on public.invitacion_qr for update to authenticated
  using (es_director_de(coro_id))
  with check (es_director_de(coro_id));

revoke update on public.invitacion_qr from authenticated;
grant update (anulada_en) on public.invitacion_qr to authenticated;
revoke delete on public.invitacion_qr from authenticated;

-- -----------------------------------------------------------------------------
-- Ver un QR sin sesión: solo nombres, y solo si sirve.
-- -----------------------------------------------------------------------------
create or replace function public.invitacion_qr_publica(p_hash text)
returns table (coro_nombre text, nombre text)
language sql security definer set search_path = public stable as $$
  select c.nombre, q.nombre
    from public.invitacion_qr q
    join public.coros c on c.id = q.coro_id
   where q.token_hash = p_hash
     and q.usada_en is null
     and q.anulada_en is null
     and q.expira_en > now();
$$;

revoke all on function public.invitacion_qr_publica(text) from public;
grant execute on function public.invitacion_qr_publica(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Aceptar: con sesión. Deja a quien lo usa como miembro aprobado.
-- -----------------------------------------------------------------------------
create or replace function public.aceptar_invitacion_qr(p_hash text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_qr public.invitacion_qr;
begin
  if auth.uid() is null then raise exception 'Entra primero'; end if;

  select * into v_qr
    from public.invitacion_qr
   where token_hash = p_hash
     and usada_en is null
     and anulada_en is null
     and expira_en > now()
   for update;

  if not found then raise exception 'Este QR no es válido, ya se usó o venció'; end if;

  insert into public.coro_acceso (perfil_id, coro_id, rol_local)
  values (auth.uid(), v_qr.coro_id, 'miembro')
  on conflict (perfil_id, coro_id) do nothing;

  update public.perfiles
     set aprobado = true,
         nombre = coalesce(nullif(nombre, ''), v_qr.nombre)
   where id = auth.uid();

  update public.invitacion_qr
     set usada_en = now(), usada_por = auth.uid()
   where id = v_qr.id;

  return v_qr.coro_id;
end;
$$;

revoke all on function public.aceptar_invitacion_qr(text) from public;
grant execute on function public.aceptar_invitacion_qr(text) to authenticated;

commit;
