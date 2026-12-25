-- Cejilla por canto (2026-12-25).
--
-- En qué traste va la cejilla (el capo) para tocar este canto: 0 es sin
-- cejilla. Es del CANTO, no de la persona: la decide quien lo dirige, igual
-- que el cifrado, y todo el coro la lee. Con cejilla c, la lectura muestra los
-- acordes como se TOCAN, `transponer(cifrado, n - c)`, y el tono que suena
-- sigue siendo el de n. Eso se calcula al leer: la columna guarda solo la
-- decisión, no un cifrado ni un tono derivado.
--
-- 0 a 7: más arriba la guitarra ya no suena a guitarra de iglesia, y un
-- cifrado que lo necesite se transpone.
--
-- Sin políticas nuevas: `cantos` tiene RLS activa y `cantos_update` deja
-- escribir solo al director del coro del canto (o al admin, por
-- `es_director_de`). La columna nueva queda bajo esa misma política; los
-- casos están en supabase/seed/verificar-rls.ts. El trigger de historial
-- (`cantos_versionar_cifrado`) solo dispara si cambia el cifrado: cambiar la
-- cejilla no crea una versión.

alter table public.cantos
  add column cejilla smallint not null default 0
    constraint cantos_cejilla_rango check (cejilla between 0 and 7);

comment on column public.cantos.cejilla is
  'Traste de la cejilla (capo) con que se toca el canto; 0 = sin cejilla. La lectura muestra transponer(cifrado, n - cejilla).';
