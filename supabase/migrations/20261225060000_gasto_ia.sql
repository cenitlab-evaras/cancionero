-- =============================================================================
-- Gasto de IA: registro de cada pedido, topes y cupo por persona
-- Diseño: docs/superpowers/specs/2026-12-25-gasto-ia-design.md
--
--   · ia_consumo: una fila por llamada a DeepSeek, con los tokens y el costo en
--     US$ COBRADO EN ESE INSTANTE (depende de la hora punta y de la tarifa
--     vigente: no se puede recalcular después, por eso se guarda). Los totales
--     por día, semana o mes se calculan al leer. Lee solo el admin; escribe
--     `registrar_consumo_ia()`, que inserta solo la fila de quien pidió y
--     amarrada a un pedido suyo de `widget_pedidos` (uno por pedido: nadie
--     infla el gasto del coro llamando la función a mano).
--   · ia_ajustes: una sola fila con el interruptor y los topes. Solo el admin
--     lee y cambia. El tope principal es SEMANAL (US$ 1, decisión del dueño del
--     2026-12-25); el mensual y el diario son opcionales (null = sin tope).
--   · ia_puede_gastar(): el servidor la llama ANTES de DeepSeek. Devuelve el
--     motivo para no llamar ('ia_apagada', 'tope_mensual', 'tope_semanal',
--     'tope_diario') o null. El admin no tiene tope (decisión del dueño, 2026-12-25), pero el
--     interruptor lo apaga también a él: es el freno de mano.
--   · El cupo diario por persona (trigger de widget_pedidos) deja el 10 fijo y
--     lee `consultas_por_persona_dia`; el admin queda fuera del cupo.
--
-- Días, semanas (lunes 00:00 a domingo 23:59) y meses se cuentan en
-- America/Santiago, igual que el cupo.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Ajustes: una fila, solo admin
-- -----------------------------------------------------------------------------
create table public.ia_ajustes (
  id                        boolean primary key default true check (id),
  ia_activa                 boolean not null default true,
  tope_semanal_usd          numeric(10, 4) not null default 1
                              check (tope_semanal_usd >= 0 and tope_semanal_usd <= 1000),
  tope_mensual_usd          numeric(10, 4)
                              check (tope_mensual_usd is null or (tope_mensual_usd >= 0 and tope_mensual_usd <= 1000)),
  tope_diario_usd           numeric(10, 4)
                              check (tope_diario_usd is null or (tope_diario_usd >= 0 and tope_diario_usd <= 1000)),
  consultas_por_persona_dia int not null default 10
                              check (consultas_por_persona_dia between 0 and 500),
  -- Aviso al admin al llegar a este porcentaje del tope semanal.
  aviso_porcentaje          int not null default 80
                              check (aviso_porcentaje between 1 and 100),
  updated_at                timestamptz not null default now(),
  updated_by                uuid references public.perfiles(id) on delete set null
);

comment on table public.ia_ajustes is
  'Interruptor y topes de la IA (una sola fila). Solo el admin lee y cambia.';

insert into public.ia_ajustes (id) values (true);

alter table public.ia_ajustes enable row level security;

create policy ia_ajustes_select on public.ia_ajustes for select to authenticated
  using (public.es_admin());

create policy ia_ajustes_update on public.ia_ajustes for update to authenticated
  using (public.es_admin())
  with check (public.es_admin());

revoke all on public.ia_ajustes from anon, authenticated;
grant select on public.ia_ajustes to authenticated;
grant update (ia_activa, tope_semanal_usd, tope_mensual_usd, tope_diario_usd, consultas_por_persona_dia, aviso_porcentaje)
  on public.ia_ajustes to authenticated;

-- Quién y cuándo los cambió lo pone la base, no el cliente.
create or replace function public.ia_ajustes_sello()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.id := true;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

revoke all on function public.ia_ajustes_sello() from public, anon, authenticated;

create trigger ia_ajustes_sello before update on public.ia_ajustes
  for each row execute function public.ia_ajustes_sello();

-- -----------------------------------------------------------------------------
-- Consumo: una fila por llamada, solo admin lee
-- -----------------------------------------------------------------------------
create table public.ia_consumo (
  id                        bigint generated always as identity primary key,
  created_at                timestamptz not null default now(),
  perfil_id                 uuid references public.perfiles(id) on delete set null,
  coro_id                   uuid references public.coros(id) on delete set null,
  pedido_id                 bigint unique references public.widget_pedidos(id) on delete set null,
  origen                    text not null check (origen in ('widget')),
  modelo                    text not null check (length(modelo) between 1 and 80),
  tokens_entrada_cache      int not null default 0 check (tokens_entrada_cache >= 0),
  tokens_entrada_sin_cache  int not null default 0 check (tokens_entrada_sin_cache >= 0),
  tokens_salida             int not null default 0 check (tokens_salida >= 0),
  costo_usd                 numeric(14, 8) not null check (costo_usd >= 0)
);

comment on table public.ia_consumo is
  'Cada llamada a la IA con su costo cobrado en ese momento. Lee el admin; escribe registrar_consumo_ia().';

create index ia_consumo_fecha_idx on public.ia_consumo (created_at desc);

alter table public.ia_consumo enable row level security;

create policy ia_consumo_select on public.ia_consumo for select to authenticated
  using (public.es_admin());

revoke all on public.ia_consumo from anon, authenticated;
grant select on public.ia_consumo to authenticated;

-- Registrar el consumo de un pedido propio. Los topes por fila son de cordura:
-- un pedido de widget manda unas instrucciones fijas (pocos miles de tokens) y
-- pide a lo más 300 de salida. El costo no puede pasar del que daría la tarifa
-- de hora punta (la más cara) para esos tokens.
create or replace function public.registrar_consumo_ia(
  p_pedido       bigint,
  p_coro         uuid,
  p_modelo       text,
  p_cache        int,
  p_sin_cache    int,
  p_salida       int,
  p_costo        numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_max numeric;
begin
  if v_uid is null then
    raise exception 'sin_sesion' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.widget_pedidos w
    where w.id = p_pedido
      and w.autor_id = v_uid
      and w.created_at > now() - interval '15 minutes'
  ) then
    raise exception 'pedido_invalido' using errcode = '42501';
  end if;

  if p_coro is not null and not public.puede_ver_coro(p_coro) then
    raise exception 'coro_invalido' using errcode = '42501';
  end if;

  if p_cache is null or p_sin_cache is null or p_salida is null or p_costo is null
     or p_cache < 0 or p_sin_cache < 0 or p_salida < 0 or p_costo < 0
     or p_cache + p_sin_cache > 50000 or p_salida > 4000 then
    raise exception 'consumo_fuera_de_rango' using errcode = '22023';
  end if;

  v_max := (p_cache * 0.006 + p_sin_cache * 0.30 + p_salida * 1.20) / 1000000.0;
  if p_costo > v_max * 1.0001 + 0.00000001 then
    raise exception 'costo_fuera_de_rango' using errcode = '22023';
  end if;

  insert into public.ia_consumo (
    perfil_id, coro_id, pedido_id, origen, modelo,
    tokens_entrada_cache, tokens_entrada_sin_cache, tokens_salida, costo_usd
  ) values (
    v_uid, p_coro, p_pedido, 'widget', left(coalesce(nullif(trim(p_modelo), ''), 'desconocido'), 80),
    p_cache, p_sin_cache, p_salida, p_costo
  );
end;
$$;

revoke all on function public.registrar_consumo_ia(bigint, uuid, text, int, int, int, numeric) from public, anon;
grant execute on function public.registrar_consumo_ia(bigint, uuid, text, int, int, int, numeric) to authenticated;

-- -----------------------------------------------------------------------------
-- ¿Se puede gastar? (antes de cada llamada)
-- -----------------------------------------------------------------------------
create or replace function public.ia_puede_gastar()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_aj        public.ia_ajustes%rowtype;
  v_ahora_cl  timestamp := now() at time zone 'America/Santiago';
  v_mes       timestamptz := date_trunc('month', v_ahora_cl) at time zone 'America/Santiago';
  -- date_trunc('week') corta en el lunes 00:00 (semana ISO).
  v_semana    timestamptz := date_trunc('week', v_ahora_cl) at time zone 'America/Santiago';
  v_dia       timestamptz := date_trunc('day', v_ahora_cl) at time zone 'America/Santiago';
  v_gasto     numeric;
begin
  if auth.uid() is null
     or not exists (select 1 from public.perfiles p where p.id = auth.uid() and p.aprobado) then
    return 'sin_sesion';
  end if;

  select * into v_aj from public.ia_ajustes where id;
  if not found or not v_aj.ia_activa then
    return 'ia_apagada';
  end if;

  if public.es_admin() then
    return null;
  end if;

  -- Del tope más largo al más corto: el mensaje dice el que más demora en volver.
  if v_aj.tope_mensual_usd is not null then
    select coalesce(sum(costo_usd), 0) into v_gasto from public.ia_consumo where created_at >= v_mes;
    if v_gasto >= v_aj.tope_mensual_usd then
      return 'tope_mensual';
    end if;
  end if;

  select coalesce(sum(costo_usd), 0) into v_gasto from public.ia_consumo where created_at >= v_semana;
  if v_gasto >= v_aj.tope_semanal_usd then
    return 'tope_semanal';
  end if;

  if v_aj.tope_diario_usd is not null then
    select coalesce(sum(costo_usd), 0) into v_gasto from public.ia_consumo where created_at >= v_dia;
    if v_gasto >= v_aj.tope_diario_usd then
      return 'tope_diario';
    end if;
  end if;

  return null;
end;
$$;

revoke all on function public.ia_puede_gastar() from public, anon;
grant execute on function public.ia_puede_gastar() to authenticated;

-- -----------------------------------------------------------------------------
-- Cupo diario por persona: lee el ajuste; el admin no tiene cupo
-- -----------------------------------------------------------------------------
create or replace function public.widget_pedidos_tope_diario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hoy_inicio timestamptz := date_trunc('day', now() at time zone 'America/Santiago') at time zone 'America/Santiago';
  limite     int;
  usados     int;
begin
  new.created_at := now();
  -- La policy de insert ya exige autor_id = auth.uid(): es el admin pidiendo a su nombre.
  if public.es_admin() and new.autor_id = auth.uid() then
    return new;
  end if;

  select consultas_por_persona_dia into limite from public.ia_ajustes where id;
  limite := coalesce(limite, 10);

  perform pg_advisory_xact_lock(hashtext('widget_pedidos:' || new.autor_id::text));
  select count(*) into usados from public.widget_pedidos
    where autor_id = new.autor_id and created_at >= hoy_inicio;
  if usados >= limite then
    -- El número viaja en el mensaje: quien pide no puede leer ia_ajustes.
    raise exception 'tope_diario_widgets:%', limite using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.widget_pedidos_tope_diario() from public, anon, authenticated;

commit;
