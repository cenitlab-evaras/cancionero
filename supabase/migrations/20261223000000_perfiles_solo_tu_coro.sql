-- =============================================================================
-- Privacidad: cada persona lee solo los perfiles de quienes comparten coro con
-- ella (dueño, 2026-12-22).
--
-- ANTES: `perfiles_select` = `id = auth.uid() or es_interno()`. Cualquier
-- cuenta aprobada (también un miembro) podía pedir por la API el nombre y el
-- correo de TODAS las cuentas de la instalación, de cualquier coro o parroquia.
-- La pantalla ya no lo mostraba (el rediseño quitó la lista «Agregar al coro»,
-- PRD §17.1-quaterdecies), pero el dato seguía abierto.
--
-- AHORA: tu perfil, los de quienes comparten al menos un coro contigo (la app
-- los necesita para nombrar inscritos, propuestas y versiones) y, para el
-- admin, todos (aprueba cuentas y administra coros). Dentro del coro se sigue
-- viendo el correo, como hoy en la app.
--
-- Efecto conocido: si alguien deja el coro, su nombre deja de aparecer en el
-- historial de versiones y en propuestas viejas para los demás (sale sin
-- nombre); el admin lo sigue viendo.
-- =============================================================================

begin;

-- ¿Comparto (aprobado) al menos un coro con esta persona? `security definer`
-- para no depender de la RLS de `coro_acceso`, que solo deja ver lo propio al
-- miembro: sin esto, el miembro no podría saber quién más está en su coro.
create or replace function public.comparte_coro(p_perfil uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.coro_acceso mio
    join public.perfiles yo on yo.id = mio.perfil_id
    join public.coro_acceso suyo on suyo.coro_id = mio.coro_id
    where mio.perfil_id = auth.uid()
      and yo.aprobado
      and yo.rol <> 'externo'
      and suyo.perfil_id = p_perfil
  )
$$;

revoke all on function public.comparte_coro(uuid) from public;
grant execute on function public.comparte_coro(uuid) to authenticated, service_role;

drop policy if exists perfiles_select on public.perfiles;
create policy perfiles_select on public.perfiles
  for select using (
    id = auth.uid()
    or public.es_admin()
    or public.comparte_coro(id)
  );

commit;
