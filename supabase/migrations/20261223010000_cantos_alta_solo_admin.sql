-- Cargar un canto nuevo es solo del admin (PRD §8.2, capacidad `cargar_canto`).
-- El director sigue corrigiendo y archivando los cantos de su coro, pero ya no
-- puede darlos de alta: antes `cantos_write` (for all) se lo permitía y la
-- restricción vivía solo en la app.

drop policy if exists cantos_write on public.cantos;

drop policy if exists cantos_insert on public.cantos;
create policy cantos_insert on public.cantos
  for insert with check (public.es_admin());

drop policy if exists cantos_update on public.cantos;
create policy cantos_update on public.cantos
  for update using (public.es_director_de(coro_id))
             with check (public.es_director_de(coro_id));

drop policy if exists cantos_delete on public.cantos;
create policy cantos_delete on public.cantos
  for delete using (public.es_director_de(coro_id));
