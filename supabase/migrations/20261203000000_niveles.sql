-- 2026-12-03 · Niveles de profundidad: Fácil, Media, Alta.
--
-- Reemplaza los dos valores de `modo` sin columna nueva. Un miembro que había
-- elegido `normal` espera la app completa: normal → alta conserva esa promesa;
-- simple → facil conserva la elección de quien quería lo mínimo.

alter table public.preferencias_perfil
  drop constraint if exists preferencias_perfil_modo_check;

update public.preferencias_perfil
   set modo = case modo
                when 'simple' then 'facil'
                when 'normal' then 'alta'
                else modo
              end
 where modo in ('simple', 'normal');

alter table public.preferencias_perfil
  add constraint preferencias_perfil_modo_check
  check (modo is null or modo in ('facil', 'media', 'alta'));

comment on column public.preferencias_perfil.modo is
  'Nivel de profundidad elegido (2026-12-03): facil, media, alta. null = todavía no eligió; el nivel efectivo lo resuelve nivelEfectivo con su rol.';

comment on column public.preferencias_perfil.mostrar_lecturas is
  'En «Mi misa», si quiere ver las lecturas ya guardadas por el director. El nivel no cambia este interruptor.';
