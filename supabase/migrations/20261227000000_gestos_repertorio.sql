-- Gestos configurables del repertorio
-- (docs/superpowers/specs/2026-12-27-gestos-repertorio-design.md §1).
--
-- Qué acción corre cada gesto de la fila para esta PERSONA: deslizar a la
-- derecha y a la izquierda. Es de la persona y vale en todo el repertorio, así
-- que va en `preferencias_perfil`. `null` = el defecto según el rol, que decide
-- el motor `lib/motores/gestos-repertorio.ts` al leer (no se persiste: si
-- cambia el rol, cambia el defecto). El check acota a la lista cerrada del
-- motor; una acción nueva se suma con otra migración.
--
-- Sin políticas nuevas: `preferencias_perfil` ya tiene RLS activa y cada uno
-- lee y escribe solo su fila (perfil_id = auth.uid()); ni el director ni el
-- admin ven la de otro. Las columnas nuevas quedan bajo esas mismas políticas;
-- los casos están en supabase/seed/verificar-rls.ts.
--
-- Que una acción de director guardada por un miembro no le dé nada: el motor
-- la descarta al leer y cada server action vuelve a comprobar la capacidad.

alter table public.preferencias_perfil
  add column if not exists gesto_derecha text
    constraint preferencias_perfil_gesto_derecha_valido check (
      gesto_derecha is null or gesto_derecha in
        ('favorita', 'compartir', 'proxima_celebracion', 'ensayo', 'archivar', 'ninguna')
    ),
  add column if not exists gesto_izquierda text
    constraint preferencias_perfil_gesto_izquierda_valido check (
      gesto_izquierda is null or gesto_izquierda in
        ('favorita', 'compartir', 'proxima_celebracion', 'ensayo', 'archivar', 'ninguna')
    );

comment on column public.preferencias_perfil.gesto_derecha is
  'Acción de deslizar a la derecha en la fila del repertorio; null = defecto según el rol.';
comment on column public.preferencias_perfil.gesto_izquierda is
  'Acción de deslizar a la izquierda en la fila del repertorio; null = defecto según el rol.';
