-- Aviso por WhatsApp al descartar una solicitud (2026-12-22,
-- docs/superpowers/specs/2026-12-22-aviso-al-descartar-design.md).
--
-- Registra CUÁNDO se le avisó a la persona; null = no se le avisó. Es un hecho,
-- no un derivado. La tabla ya tiene RLS activa y la política `solicitud_admin`
-- cubre la columna nueva: solo el admin la lee y la escribe.
alter table public.solicitud
  add column aviso_descarte_en timestamptz;

comment on column public.solicitud.aviso_descarte_en is
  'Cuándo se le avisó por WhatsApp que su solicitud fue descartada; null si no se le avisó.';
