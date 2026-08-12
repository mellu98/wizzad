-- Cartelle nei progetti dello Studio (applicata anche via MCP: studio_folders).
--
-- Un brand può avere più prodotti, o test staccati che non devono mescolarsi:
-- la cartella è il contenitore. Ogni cartella può usare la Bibbia del brand
-- (bibbia_mode = 'brand') o averne UNA PROPRIA (bibbia_mode = 'propria'):
-- stessa struttura di sezioni, contenuto suo, e l'AI dei progetti dentro la
-- cartella legge SOLO quella — la knowledge base si adatta alla cartella.
--
-- Le sezioni di cartella vivono in bibbia_sections con folder_id valorizzato;
-- il vincolo unico passa da (brand, path) a (brand, path, coalesce(folder_id, 0))
-- così la stessa sezione può esistere a livello brand e in ogni cartella.
--
-- Rollback:
--   drop index if exists bibbia_sections_uq_idx;
--   delete from bibbia_sections where folder_id is not null;
--   alter table bibbia_sections add constraint bibbia_sections_uq unique (brand, path);
--   alter table bibbia_sections drop column if exists folder_id;
--   alter table studio_projects drop column if exists folder_id;
--   drop table if exists studio_folders;

create table if not exists studio_folders (
  id bigserial primary key,
  brand text not null references brands(id),
  name text not null,
  note text,
  bibbia_mode text not null default 'brand' check (bibbia_mode in ('brand','propria')),
  created_at timestamptz not null default now()
);
create index if not exists studio_folders_brand_idx on studio_folders (brand, created_at);

alter table studio_projects add column if not exists folder_id bigint references studio_folders(id) on delete set null;
alter table bibbia_sections add column if not exists folder_id bigint references studio_folders(id) on delete cascade;

alter table bibbia_sections drop constraint if exists bibbia_sections_uq;
create unique index if not exists bibbia_sections_uq_idx on bibbia_sections (brand, path, coalesce(folder_id, 0));
