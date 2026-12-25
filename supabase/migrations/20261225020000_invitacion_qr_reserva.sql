-- =============================================================================
-- QR personal: reserva atómica y tope de intentos fallidos (2026-12-25)
--
-- Antes: /unirse comprobaba que el QR servía, creaba la cuenta y recién al
-- aceptar lo marcaba usado. Varios envíos en paralelo creaban varias cuentas,
-- y con «Ya tengo cuenta» el servidor probaba contraseñas de cualquier correo
-- sin límite (el QR no se gastaba al fallar).
--
-- Ahora el servidor (solo con la clave de servicio):
--   · reservar_invitacion_qr: reserva el QR 2 minutos, un intento a la vez;
--   · fallo_invitacion_qr: cuenta un fallo y suelta la reserva; al quinto
--     fallo anula el QR;
--   · liberar_invitacion_qr: suelta la reserva sin contar fallo.
-- Cada llamada que suelta exige el id de SU reserva: un intento no puede
-- soltar ni contarle fallos a la reserva de otro.
-- =============================================================================

begin;

alter table public.invitacion_qr
  add column reserva_id        uuid,
  add column reservada_hasta   timestamptz,
  add column intentos_fallidos integer not null default 0
    check (intentos_fallidos between 0 and 5);

-- Las columnas nuevas no las escribe nadie con sesión (ya solo hay grant de
-- update sobre anulada_en para authenticated: ver 20261224010000).

create or replace function public.reservar_invitacion_qr(p_hash text)
returns table (reserva uuid, nombre text)
language plpgsql security definer set search_path = public as $$
declare v_qr public.invitacion_qr; v_reserva uuid := gen_random_uuid();
begin
  select * into v_qr
    from public.invitacion_qr q
   where q.token_hash = p_hash
     and q.usada_en is null
     and q.anulada_en is null
     and q.expira_en > now()
     and q.intentos_fallidos < 5
     and (q.reservada_hasta is null or q.reservada_hasta < now())
   for update skip locked;

  if not found then return; end if;

  update public.invitacion_qr
     set reserva_id = v_reserva, reservada_hasta = now() + interval '2 minutes'
   where id = v_qr.id;

  return query select v_reserva, v_qr.nombre;
end;
$$;

create or replace function public.fallo_invitacion_qr(p_hash text, p_reserva uuid)
returns boolean  -- true si con este fallo el QR quedó anulado
language plpgsql security definer set search_path = public as $$
declare v_intentos integer;
begin
  update public.invitacion_qr
     set intentos_fallidos = intentos_fallidos + 1,
         anulada_en = case when intentos_fallidos + 1 >= 5 then now() else anulada_en end,
         reserva_id = null,
         reservada_hasta = null
   where token_hash = p_hash and reserva_id = p_reserva
  returning intentos_fallidos into v_intentos;

  return coalesce(v_intentos >= 5, false);
end;
$$;

create or replace function public.liberar_invitacion_qr(p_hash text, p_reserva uuid)
returns void
language sql security definer set search_path = public as $$
  update public.invitacion_qr
     set reserva_id = null, reservada_hasta = null
   where token_hash = p_hash and reserva_id = p_reserva;
$$;

revoke all on function public.reservar_invitacion_qr(text) from public, anon, authenticated;
revoke all on function public.fallo_invitacion_qr(text, uuid) from public, anon, authenticated;
revoke all on function public.liberar_invitacion_qr(text, uuid) from public, anon, authenticated;
grant execute on function public.reservar_invitacion_qr(text) to service_role;
grant execute on function public.fallo_invitacion_qr(text, uuid) to service_role;
grant execute on function public.liberar_invitacion_qr(text, uuid) to service_role;

commit;
