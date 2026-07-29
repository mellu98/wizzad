-- Il flow di vendita di un'ad, e la sezione di ogni scena.
--
-- Una scena non e' "la numero 4": e' "la prova sociale", e sa da sola cosa
-- deve ottenere e come si scrive (il catalogo sta in lib/studio/flows.ts).
-- Senza questa colonna l'AI riceve "scrivi qualcosa per la scena 4", che e'
-- il modo piu' sicuro per farsi dare del riempitivo.
--
-- `variants` tiene le stesse scene scritte in modi diversi: si confrontano e
-- si sceglie, invece di sovrascrivere e pentirsi.
alter table studio_projects add column if not exists flow text;
alter table studio_scenes add column if not exists section text;
alter table studio_scenes add column if not exists variants jsonb not null default '[]'::jsonb;

create index if not exists studio_scenes_section_idx on studio_scenes (brand, project_id, section);
