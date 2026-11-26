-- 2026-11-25 · El «Voy» del modo simple.
--
-- El miembro que solo lee e inscribe no elige «a cantar / a tocar»: dice Voy o
-- No voy. Para no falsear el resumen del director se agrega un tercer aporte
-- neutro, `asistencia`, que no cuenta como voz ni como instrumento y no lleva
-- instrumento propio. El control completo de dos opciones sigue en el modo
-- normal y en el detalle de la misa.

alter table public.misa_participante
  drop constraint if exists misa_participante_aporte_check;
alter table public.misa_participante
  add constraint misa_participante_aporte_check
  check (aporte in ('vocal', 'instrumental', 'asistencia'));

alter table public.misa_participante
  drop constraint if exists instrumento_solo_si_toca;
alter table public.misa_participante
  add constraint instrumento_solo_si_toca check (
    (aporte = 'instrumental' and instrumento is not null) or
    (aporte in ('vocal', 'asistencia') and instrumento is null)
  );
