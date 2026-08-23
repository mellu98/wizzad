-- La coda di render dell'autoediting.
--
-- Il render non gira su serverless (occupare una funzione per minuti per ciò
-- che una macchina vera fa gratis), quindi il video finale lo produce un
-- WORKER esterno: reclama un job, riceve il pacchetto Remotion già pronto,
-- renderizza, carica l'MP4 nel nostro storage e consegna. La tabella è il
-- contratto fra la piattaforma e quella macchina.
--
-- Un solo job aperto per progetto: premere «Monta» due volte è un montaggio,
-- non due.

create table if not exists studio_render_jobs (
  id bigserial primary key,
  brand text not null references brands(id),
  project_id bigint not null,
  stato text not null default 'in_attesa'
    check (stato in ('in_attesa', 'preso', 'fatto', 'errore', 'annullato')),
  preso_da text,
  preso_il timestamptz,
  video_url text,
  errore text,
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);

create unique index if not exists studio_render_aperto_uq
  on studio_render_jobs (project_id) where stato in ('in_attesa', 'preso');
create index if not exists studio_render_drain_ix
  on studio_render_jobs (stato, creato_il);

alter table studio_render_jobs enable row level security;
revoke all on studio_render_jobs from anon, authenticated;

-- Rollback:
--   drop table if exists studio_render_jobs;
