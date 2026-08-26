-- Le versioni di un montaggio: provare tre aperture senza perderne due.
--
-- Un'ad si testa cambiando il montaggio, non il materiale: le clip sono già
-- pagate, e riordinarle costa zero. È la stessa idea delle varianti del copy —
-- «cambiare l'apertura senza ripagare l'ad» — portata un passo più avanti,
-- dove il costo è addirittura nullo.
--
-- Finora il montaggio era UNO: `studio_projects.montaggio`. Modificarlo
-- sovrascriveva quello di prima, quindi la seconda idea si provava buttando la
-- prima — e chi monta non prova più.
--
-- `studio_projects.montaggio` resta il montaggio ATTIVO, e non diventa una
-- seconda verità: il render legge sempre e solo quello. Qui si conservano le
-- versioni messe da parte, e «usa questa» le copia nell'attivo.

create table if not exists studio_montaggi (
  id          bigserial primary key,
  brand       text not null references brands(id) on delete cascade,
  project_id  bigint not null references studio_projects(id) on delete cascade,
  nome        text not null,
  doc         jsonb not null,
  -- Cosa conteneva quando è stata messa da parte: serve a scegliere senza
  -- doverla caricare. Non è un calcolo che invecchia — è una fotografia.
  segmenti    integer not null default 0,
  durata_s    numeric,
  creato_il   timestamptz not null default now()
);

create index if not exists idx_montaggi_progetto on studio_montaggi(project_id, creato_il desc);

alter table studio_montaggi enable row level security;
revoke all on studio_montaggi from anon, authenticated;

comment on table studio_montaggi is
  'Le versioni messe da parte di un montaggio. L''attivo resta studio_projects.montaggio: qui non c''è una seconda verità, c''è una storia.';

-- Rollback:
--   drop table studio_montaggi;
