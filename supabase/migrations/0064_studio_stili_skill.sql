-- Le skill di stile: catalogo scrivibile, storico, proposte.
--
-- Il catalogo di codice (lib/studio/styles.ts) resta la base: versionato col
-- software, uguale per tutti, sempre completo. Queste tabelle sono quello che
-- ci si mette sopra — e solo quello. Con lo stesso slug la riga SOSTITUISCE,
-- con uno slug nuovo AGGIUNGE. Non c'è migrazione dei dati: se il database non
-- risponde si lavora col codice.
--
-- Rollback: drop table studio_style_proposte, studio_style_versions, studio_styles.

create table if not exists studio_styles (
  id           bigserial primary key,
  slug         text not null,
  -- null = stile di piattaforma, valido per tutti i tenant
  brand        text,
  nome         text not null,
  icon         text not null default '·',
  tagline      text,
  quando       text,
  -- il blocco che apre ogni prompt: la parte che pesa di più
  immagine     text not null,
  video        text not null,
  serve_avatar boolean not null default false,
  famiglia     text,
  fisicita     text,
  camera       text,
  moto         jsonb not null default '[]'::jsonb,
  errori       jsonb not null default '[]'::jsonb,
  motori       jsonb not null default '{}'::jsonb,
  -- da dove nasce: 'catalogo' se materializza uno stile del codice, 'copia' se
  -- parte da un altro, 'nuovo' se scritto da zero
  origine      text not null default 'nuovo',
  base_slug    text,
  attivo       boolean not null default true,
  versione     integer not null default 1,
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Uno slug per brand. Il coalesce serve perché in Postgres due null non sono
-- uguali: senza, la stessa riga di piattaforma potrebbe esistere due volte.
create unique index if not exists uq_studio_styles_slug
  on studio_styles (coalesce(brand, '~piattaforma~'), slug);

-- Ogni scrittura lascia la versione precedente: tornare indietro deve costare
-- un clic, non la memoria di com'era.
create table if not exists studio_style_versions (
  id         bigserial primary key,
  style_id   bigint not null references studio_styles(id) on delete cascade,
  versione   integer not null,
  dati       jsonb not null,
  motivo     text,
  autore     text,
  creato_il  timestamptz not null default now(),
  unique (style_id, versione)
);

create index if not exists idx_style_versions on studio_style_versions (style_id, versione desc);

-- Il miglioramento automatico propone, non applica: la proposta resta qui
-- finché non viene letta e decisa. L'evidenza da cui nasce viene salvata con
-- lei, altrimenti fra un mese è un'opinione senza fonte.
create table if not exists studio_style_proposte (
  id         bigserial primary key,
  style_id   bigint references studio_styles(id) on delete set null,
  slug       text not null,
  brand      text,
  proposta   jsonb not null,
  motivo     text not null default '',
  evidenza   jsonb not null default '{}'::jsonb,
  stato      text not null default 'aperta',
  modello    text,
  costo_eur  numeric,
  creato_il  timestamptz not null default now(),
  deciso_il  timestamptz
);

create index if not exists idx_style_proposte on studio_style_proposte (stato, creato_il desc);
