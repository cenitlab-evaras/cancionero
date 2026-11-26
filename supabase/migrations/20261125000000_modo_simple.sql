alter table public.preferencias_perfil
  add column if not exists modo text,
  add column if not exists tamano_letra_elegido boolean not null default false,
  add column if not exists mostrar_lecturas boolean not null default false;

alter table public.preferencias_perfil
  drop constraint if exists preferencias_perfil_modo_check;
alter table public.preferencias_perfil
  add constraint preferencias_perfil_modo_check
  check (modo is null or modo in ('simple', 'normal'));

update public.preferencias_perfil
   set tamano_letra_elegido = true
 where tamano_letra in (18, 28);

comment on column public.preferencias_perfil.modo is
  'Modo de la app elegido por la persona (2026-11-25). null = todavía no eligió; el modo efectivo lo resuelve modoEfectivo con su rol.';
comment on column public.preferencias_perfil.tamano_letra_elegido is
  'true si la persona tocó «Aa». El modo simple usa Grande mientras sea false.';
comment on column public.preferencias_perfil.mostrar_lecturas is
  'En el modo simple, si quiere ver las lecturas ya guardadas por el director en «Mi misa».';
