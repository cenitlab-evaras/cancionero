-- =============================================================================
-- Solicitudes que llegan por el bot de WhatsApp (QR → bot → solicitud)
-- Diseño: docs/superpowers/specs/2026-12-20-qr-bot-solicitudes-design.md §4
--
-- Cuatro tablas, todas SOLO del admin (RLS activa en esta misma migración).
-- El endpoint del bot escribe con la clave secreta después de validar la firma
-- HMAC; la RLS es la red de seguridad para cualquier otra ruta.
-- Los teléfonos se guardan en E.164 sin `+`, tal como llegan de Meta.
-- =============================================================================

-- Todo o nada: si algo falla a mitad, no queda `invitacion_insert` borrada sin
-- su reemplazo (ni tablas a medias).
begin;

-- Origen del QR: cada código identifica DÓNDE se escaneó (una parroquia, un
-- evento). El código viaja en el mensaje que abre el bot.
create table public.origen_qr (
  id         uuid primary key default gen_random_uuid(),
  codigo     text not null unique check (codigo ~ '^[A-Z0-9-]{2,30}$'),
  nombre     text not null,
  activo     boolean not null default true,
  creado_por uuid references public.perfiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Conversación del bot. `abandonada` NO se guarda: se calcula al leer (sin
-- actividad por más de 7 días). `respuestas` son datos crudos del usuario, no
-- derivados. Una sola conversación en curso por teléfono.
create table public.bot_conversacion (
  id               uuid primary key default gen_random_uuid(),
  telefono         text not null,
  origen_codigo    text,
  respuestas       jsonb not null default '{}'::jsonb,
  paso             text not null,
  reintentos       int not null default 0,
  estado           text not null default 'en_curso'
                   check (estado in ('en_curso', 'terminada')),
  nombre_perfil    text,
  ultimo_id_externo text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create unique index bot_conversacion_en_curso_uk
  on public.bot_conversacion (telefono)
  where estado = 'en_curso';

-- Idempotencia: Meta reintenta los webhooks; el id del mensaje se registra y un
-- segundo intento no tiene efecto.
create table public.bot_mensaje_procesado (
  id_externo   text primary key,
  procesado_en timestamptz not null default now()
);

-- La solicitud que queda en la bandeja del admin.
create table public.solicitud (
  id              uuid primary key default gen_random_uuid(),
  conversacion_id uuid references public.bot_conversacion(id) on delete set null,
  telefono        text not null,
  nombre          text,
  email           text,
  rol_declarado   text,
  coro_nombre     text,
  parroquia       text,
  ciudad          text,
  integrantes     text,
  origen_codigo   text,
  estado          text not null default 'pendiente'
                  check (estado in ('pendiente', 'aprobada_coro_nuevo', 'aprobada_miembro', 'descartada')),
  resuelta_por    uuid references public.perfiles(id) on delete set null,
  resuelta_en     timestamptz,
  coro_id         uuid references public.coros(id) on delete set null,
  invitacion_id   uuid references public.invitacion(id) on delete set null,
  nota            text,
  created_at      timestamptz not null default now()
);

-- La bandeja: pendientes primero, las más nuevas arriba.
create index solicitud_estado_idx on public.solicitud (estado, created_at desc);

-- Una conversación deja a lo sumo una solicitud (dos mensajes simultáneos no la duplican).
create unique index solicitud_conversacion_unica
  on public.solicitud (conversacion_id)
  where conversacion_id is not null;

-- RLS activa en la misma migración que crea las tablas (regla del producto).
alter table public.origen_qr             enable row level security;
alter table public.bot_conversacion      enable row level security;
alter table public.bot_mensaje_procesado enable row level security;
alter table public.solicitud             enable row level security;

create policy origen_qr_admin on public.origen_qr
  for all using (public.es_admin()) with check (public.es_admin());
create policy bot_conversacion_admin on public.bot_conversacion
  for all using (public.es_admin()) with check (public.es_admin());
create policy bot_mensaje_procesado_admin on public.bot_mensaje_procesado
  for all using (public.es_admin()) with check (public.es_admin());
create policy solicitud_admin on public.solicitud
  for all using (public.es_admin()) with check (public.es_admin());

grant select, insert, update, delete on public.origen_qr             to authenticated;
grant select, insert, update, delete on public.bot_conversacion      to authenticated;
grant select, insert, update, delete on public.bot_mensaje_procesado to authenticated;
grant select, insert, update, delete on public.solicitud             to authenticated;

-- -----------------------------------------------------------------------------
-- invitacion_insert: el admin también invita MIEMBROS
-- -----------------------------------------------------------------------------
-- Decisión del dueño 2026-12-20 (aprobar solicitudes como miembro): el admin
-- puede invitar a un miembro a cualquier coro sin ser director de él. Se
-- conservan las ramas existentes (el admin invita directores; el director del
-- coro invita miembros de SU coro) y `creada_por = auth.uid()`.
drop policy if exists invitacion_insert on public.invitacion;
create policy invitacion_insert on public.invitacion
  for insert with check (
    creada_por = auth.uid()
    and (
      (rol_local = 'director' and public.es_admin())
      or (rol_local = 'miembro' and public.es_admin())
      or (
        rol_local = 'miembro'
        and exists (
          select 1 from public.coro_acceso a
          join public.perfiles p on p.id = a.perfil_id
           where a.coro_id = public.invitacion.coro_id
             and a.perfil_id = auth.uid()
             and a.rol_local = 'director'
             and p.aprobado
        )
      )
    )
  );

commit;
