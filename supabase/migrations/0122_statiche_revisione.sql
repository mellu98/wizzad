-- La revisione di un lotto di statiche: tenuta o scartata, e perché.
--
-- Un lotto da trenta immagini senza una decisione è trenta immagini che
-- restano lì: non si sa quali sono buone, rigenerare le brutte significa
-- rifare tutto, e consegnarne dieci vuol dire ripescarle a mano dalla
-- libreria. La decisione è il pezzo che rende il bulk usabile.
--
-- `esito` è NULL finché nessuno ha guardato: «non deciso» e «scartata» sono
-- due cose diverse, e confonderle farebbe rigenerare roba che nessuno ha
-- ancora visto.
alter table studio_static_items
  add column if not exists esito text check (esito in ('tenuta', 'scartata')),
  add column if not exists nota text,
  add column if not exists rigenerata_da bigint references studio_static_items(id) on delete set null;

create index if not exists idx_static_items_esito on studio_static_items(batch_id, esito);

comment on column studio_static_items.esito is
  'La decisione umana: tenuta, scartata, o NULL se non ancora guardata. Non deciso e scartata sono cose diverse.';
comment on column studio_static_items.rigenerata_da is
  'Da quale riga scartata nasce questa: il lotto tiene la storia dei tentativi invece di sovrascriverli.';

-- Rollback:
--   alter table studio_static_items drop column esito, drop column nota, drop column rigenerata_da;
