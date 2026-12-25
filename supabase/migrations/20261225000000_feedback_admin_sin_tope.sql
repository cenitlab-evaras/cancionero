-- =============================================================================
-- Comentarios: el admin no tiene tope diario (pedido del dueño, 2026-12-25)
--
-- El tope de 5 por día existe para que nadie del coro llene la bandeja; el
-- admin es quien la revisa y prueba la app, así que no lo tiene. Se reemplazan
-- las dos funciones que lo hacían cumplir (comentarios y capturas); todo lo
-- demás (carpeta propia, nombre, aprobado, created_at del servidor) sigue igual.
-- `es_admin()` lee auth.uid(): en el trigger, la policy de insert ya exige que
-- autor_id = auth.uid(), así que es el admin escribiendo a su nombre.
-- =============================================================================

begin;

create or replace function public.feedback_tope_diario()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_inicio_dia timestamptz :=
    date_trunc('day', now() at time zone 'America/Santiago') at time zone 'America/Santiago';
  v_hoy int;
begin
  new.created_at := now();
  if public.es_admin() and new.autor_id = auth.uid() then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext(new.autor_id::text));

  select count(*) into v_hoy
  from public.feedback
  where autor_id = new.autor_id
    and created_at >= v_inicio_dia;

  if v_hoy >= 5 then
    raise exception 'Llegaste a 5 comentarios hoy.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.feedback_tope_diario() from public, anon, authenticated;

create or replace function public.puede_subir_captura_feedback(p_nombre text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_uid        uuid := auth.uid();
  v_inicio_dia timestamptz :=
    date_trunc('day', now() at time zone 'America/Santiago') at time zone 'America/Santiago';
  v_hoy        int;
begin
  if v_uid is null
     or p_nombre !~ '^[0-9a-f-]{36}/[0-9]{13}\.jpg$'
     or split_part(p_nombre, '/', 1) <> v_uid::text
     or not exists (select 1 from public.perfiles p where p.id = v_uid and p.aprobado) then
    return false;
  end if;

  if public.es_admin() then
    return true;
  end if;

  perform pg_advisory_xact_lock(hashtext('feedback-captura:' || v_uid::text));

  select count(*) into v_hoy
  from storage.objects o
  where o.bucket_id = 'feedback'
    and split_part(o.name, '/', 1) = v_uid::text
    and o.created_at >= v_inicio_dia;

  return v_hoy < 5;
end;
$$;

revoke all on function public.puede_subir_captura_feedback(text) from public, anon;
grant execute on function public.puede_subir_captura_feedback(text) to authenticated, service_role;

commit;
