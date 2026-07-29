-- Da dove viene un'immagine e quale versione vale.
--
-- Un frame preso da un'ad genera figli: senza sottotitoli, senza personaggio,
-- su greenscreen, rifatto col nostro avatar, animato. Senza parentela sono
-- venti file sciolti in libreria e non si torna piu indietro.
--
--   parent_id  - da quale asset e stato prodotto
--   op         - con quale operazione (no_subs, no_person, greenscreen, rifai, anima)
--   chosen_id  - quale figlio e la versione definitiva di questo asset
alter table studio_assets add column if not exists parent_id bigint references studio_assets(id) on delete set null;
alter table studio_assets add column if not exists chosen_id bigint references studio_assets(id) on delete set null;
alter table studio_assets add column if not exists op text;

create index if not exists studio_assets_parent_idx on studio_assets (parent_id);
