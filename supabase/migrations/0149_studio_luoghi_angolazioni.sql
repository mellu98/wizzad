-- Un luogo ha più inquadrature, non una sola.
--
-- Il riferimento bloccato è la tavola vuota: la stanza. Ma un'ad la riprende
-- da punti precisi — la camera dell'ospite, quella del conduttore, il totale —
-- e ognuno di quei punti è un'immagine da pagare una volta e riusare in ogni
-- ad girata lì. Prima le due camere del podcast nascevano dentro l'ad e
-- morivano con lei: il luogo era ricorrente, le sue inquadrature no.
alter table studio_luoghi
  add column if not exists angolazioni jsonb not null default '[]'::jsonb,
  -- da quale studio standard del catalogo è nato, se è nato da uno
  add column if not exists preset text;

-- Rollback:
--   alter table studio_luoghi drop column if exists angolazioni, drop column if exists preset;
