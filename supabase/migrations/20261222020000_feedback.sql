-- =============================================================================
-- Comentarios con captura (feedback) — tabla, tope diario, bucket privado y RLS
-- Diseño: docs/superpowers/specs/2026-12-22-feedback-design.md
--
-- QUÉ ENTRA:
--   Cualquier persona aprobada deja un comentario («falla» o «idea») desde la
--   pantalla en que está, con el contexto de esa pantalla y, opcionalmente, una
--   captura. El admin los lee y los marca «revisado».
--
-- REGLAS (la RLS las hace cumplir; la interfaz solo las refleja):
--   · Solo inserta quien tiene `perfiles.aprobado`, y siempre a su nombre.
--   · Cada uno ve lo suyo; `es_admin()` ve y actualiza todo.
--   · Nadie borra, ni el admin: no hay política ni privilegio de delete. El
--     feedback es el registro de lo que dijo el coro.
--   · Tope de 5 por autor por día del reloj de `America/Santiago`, en un trigger
--     (no en la acción): la regla vive donde no se puede saltar.
--   · La captura va a un bucket PRIVADO: 1 MB, solo JPEG, una carpeta por autor
--     (`<auth.uid()>/<epoch-ms>.jpg`). Se ve con URL firmada.
-- =============================================================================

begin;

create table public.feedback (
  id          uuid primary key default gen_random_uuid(),
  autor_id    uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  tipo        text check (tipo is null or tipo in ('falla', 'idea')),
  texto       text not null check (length(trim(texto)) between 1 and 2000),
  ruta        text check (ruta is null or length(ruta) <= 500),
  -- Dónde estaba y con qué (rol, coro, ancho de pantalla…). Datos crudos del
  -- momento, no derivados.
  -- Acotado: es texto que viene del cliente y no debe ser un vertedero.
  contexto    jsonb not null default '{}'::jsonb
                check (octet_length(contexto::text) <= 4000),
  -- Ruta del objeto en el bucket `feedback`: `<autor_id>/<epoch-ms>.jpg`.
  imagen      text check (imagen is null or length(imagen) <= 300),
  estado      text not null default 'nuevo' check (estado in ('nuevo', 'revisado')),
  revisado_en timestamptz,
  created_at  timestamptz not null default now()
);

comment on table public.feedback is
  'Comentarios con captura de quienes usan la app. Cada uno ve los suyos; el admin ve y revisa todos. Nadie borra. Tope: 5 por autor por día de America/Santiago (trigger).';
comment on column public.feedback.imagen is
  'Ruta del objeto en el bucket privado `feedback` (<autor_id>/<epoch-ms>.jpg). Se ve con URL firmada.';

create index feedback_autor_creado_idx on public.feedback (autor_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Tope diario: 5 por autor por día de America/Santiago.
-- -----------------------------------------------------------------------------
-- `security definer` para contar TODAS las filas del autor sin depender de lo
-- que la RLS le deje ver. El advisory lock serializa a un mismo autor: sin él,
-- seis inserciones concurrentes verían las cinco o menos y pasarían todas.
-- El día se corta en la medianoche de Santiago (con su horario de verano), no
-- en la del servidor.
-- `created_at` lo fija el servidor SIEMPRE (`now()`), antes de contar: con una
-- fecha pasada en el insert se saltaría el tope, porque la fila no contaría
-- como de hoy. (Además la columna no está en el grant de insert.)
create or replace function public.feedback_tope_diario()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_inicio_dia timestamptz :=
    date_trunc('day', now() at time zone 'America/Santiago') at time zone 'America/Santiago';
  v_hoy int;
begin
  new.created_at := now();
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

create trigger feedback_tope_diario
  before insert on public.feedback
  for each row execute function public.feedback_tope_diario();

-- -----------------------------------------------------------------------------
-- RLS — activa en la MISMA migración que crea la tabla.
-- -----------------------------------------------------------------------------
alter table public.feedback enable row level security;

-- Privilegios mínimos: sin delete para nadie; insert solo de las columnas que
-- escribe la persona (no id, estado, revisado_en ni created_at); update solo de
-- dos columnas (la `imagen` solo la anula el servidor al purgar, con la clave de
-- servicio), y solo el admin pasa la política.
revoke all on public.feedback from anon, authenticated;
grant select on public.feedback to authenticated;
grant insert (autor_id, tipo, texto, ruta, contexto, imagen) on public.feedback to authenticated;
grant update (estado, revisado_en) on public.feedback to authenticated;

create policy feedback_select on public.feedback
  for select to authenticated
  using (autor_id = auth.uid() or public.es_admin());

-- Aprobado, a su nombre, nacido «nuevo». Si trae captura, tiene que estar en su
-- propia carpeta del bucket: nadie apunta su comentario a la captura de otro.
create policy feedback_insert on public.feedback
  for insert to authenticated
  with check (
    autor_id = auth.uid()
    and estado = 'nuevo'
    and revisado_en is null
    and (imagen is null or imagen ~ ('^' || autor_id::text || '/[0-9]{13}\.jpg$'))
    and exists (select 1 from public.perfiles p where p.id = auth.uid() and p.aprobado)
  );

-- Solo el admin revisa. Las columnas que puede tocar las limita el grant de arriba.
create policy feedback_update on public.feedback
  for update to authenticated
  using (public.es_admin())
  with check (public.es_admin());

-- Sin política de delete.

-- =============================================================================
-- Storage · bucket `feedback` (privado)
-- =============================================================================
-- Ruta: <auth.uid()>/<epoch-ms>.jpg. Solo JPEG y hasta 1 MB: el cliente
-- recomprime antes de subir, y el bucket lo exige aunque el cliente falle.
-- Y para no llenar el almacenamiento de archivos: nombre con forma fija y, como
-- mucho, 5 objetos por autor por día de America/Santiago (como el tope de filas).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback', 'feedback', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Lee su carpeta, o el admin cualquiera.
create policy feedback_objetos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'feedback'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin())
  );

-- Quién puede subir este objeto. Una función y no el predicado suelto: el conteo
-- tiene que ver TODOS los objetos de la carpeta sin depender de la RLS, y el
-- nombre viene de afuera (se valida la forma antes de usarlo). Es VOLATILE a
-- propósito: el lock por autor serializa subidas concurrentes, y el conteo,
-- ya con el lock, ve lo que la subida anterior confirmó.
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

-- Sube a su carpeta, con nombre `<uid>/<13 dígitos>.jpg`, aprobado y con cupo del día.
create policy feedback_objetos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'feedback'
    and public.puede_subir_captura_feedback(name)
  );

-- Sin update ni delete: una captura no se pisa ni se borra.

notify pgrst, 'reload schema';

commit;
