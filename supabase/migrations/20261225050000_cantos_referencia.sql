-- Audio o video de referencia por canto
-- (docs/superpowers/specs/2026-12-25-lectura-acordesweb-design.md §2).
--
-- Un ENLACE (YouTube, Spotify o similar) que pega quien dirige al editar el
-- canto. Decisión del dueño: solo enlace, nada se sube ni se guarda como
-- archivo. En la lectura, un YouTube se incrusta (youtube-nocookie) y el resto
-- se abre fuera; eso se decide al leer (`lib/motores/referencia.ts`), la
-- columna guarda solo la URL. null = sin referencia.
--
-- El check repite lo que valida el motor en la acción: https y hasta 500
-- caracteres. Sin políticas nuevas: `cantos` tiene RLS activa y `cantos_update`
-- deja escribir solo al director del coro del canto (o al admin, por
-- `es_director_de`). El trigger de historial (`cantos_versionar_cifrado`) solo
-- dispara si cambia el cifrado: cambiar el enlace no crea una versión. Los
-- casos están en supabase/seed/verificar-rls.ts.

alter table public.cantos
  add column referencia_url text
    constraint cantos_referencia_url_https check (
      referencia_url is null
      or (referencia_url like 'https://%' and char_length(referencia_url) <= 500)
    );

comment on column public.cantos.referencia_url is
  'Enlace https (≤ 500) a un audio o video de referencia del canto; null = sin referencia. Lo pone quien dirige.';
