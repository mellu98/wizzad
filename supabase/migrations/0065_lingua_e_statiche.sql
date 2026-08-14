-- Lingua dei contenuti e ad statiche in blocco.
--
-- Due cose che si tengono: quando produci la stessa ad per sette mercati, la
-- lingua smette di essere un'impostazione e diventa una dimensione della
-- produzione. Un lotto è «questi riferimenti × queste lingue».
--
-- Rollback:
--   alter table accounts drop column lingua;
--   alter table studio_projects drop column lingua;
--   drop table studio_static_items, studio_static_batches;

-- La lingua in cui esce il contenuto: speech, copy, sottotitoli, testo sulle
-- statiche. NON è la lingua dell'interfaccia, che resta italiana perché la usa
-- chi gestisce, non chi compra.
alter table accounts        add column if not exists lingua text not null default 'it';
-- Il progetto può uscire dal default del brand: un brand italiano che testa il
-- mercato tedesco non cambia impostazione, apre un progetto in tedesco.
alter table studio_projects add column if not exists lingua text;

-- ── Le statiche in blocco ───────────────────────────────────────────────────
--
-- Un lotto parte da ad che già funzionano e produce N × M immagini: N
-- riferimenti per M lingue. Il costo è il prodotto, non la somma, ed è la
-- ragione per cui la stima va dichiarata e prenotata prima di partire.

create table if not exists studio_static_batches (
  id          bigserial primary key,
  brand       text not null,
  nome        text not null,
  -- lo stile che apre ogni prompt del lotto (slug del catalogo skill)
  stile       text,
  modello     text,
  avatar_id   bigint references studio_avatars(id) on delete set null,
  formato     text not null default '4:5',
  -- cosa deve dire questa serie: l'angolo, non il testo
  angolo      text,
  brief       text,
  lingue      text[] not null default '{it}',
  -- quante varianti per ogni riferimento × lingua
  varianti    integer not null default 1,
  stato       text not null default 'bozza',
  stima_eur   numeric,
  creato_il   timestamptz not null default now(),
  finito_il   timestamptz
);

create index if not exists idx_static_batches on studio_static_batches (brand, creato_il desc);

-- Una riga per ogni immagine che il lotto deve produrre. Esiste prima che la
-- generazione parta: così un lotto interrotto si vede per quello che è —
-- quante fatte, quante no e perché — invece di sparire.
create table if not exists studio_static_items (
  id           bigserial primary key,
  batch_id     bigint not null references studio_static_batches(id) on delete cascade,
  brand        text not null,
  -- da quale ad si parte: l'asset in libreria e/o l'URL diretto
  ref_asset_id bigint references studio_assets(id) on delete set null,
  ref_url      text not null,
  lingua       text not null,
  variante     integer not null default 1,
  -- come è fatta l'ad di partenza: layout, ruolo di ogni testo, prova, CTA
  struttura    jsonb,
  -- il testo riscritto per QUESTA lingua (non tradotto)
  copy         jsonb,
  prompt       text,
  job_id       bigint references studio_jobs(id) on delete set null,
  asset_id     bigint references studio_assets(id) on delete set null,
  stato        text not null default 'attesa',
  errore       text,
  creato_il    timestamptz not null default now(),
  finito_il    timestamptz
);

create index if not exists idx_static_items on studio_static_items (batch_id, id);
create index if not exists idx_static_items_job on studio_static_items (job_id);
