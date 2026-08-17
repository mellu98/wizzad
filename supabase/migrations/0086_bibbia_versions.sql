-- Lo storico della Bibbia: cosa c'era prima di sovrascrivere.
--
-- La regola era già dichiarata in CLAUDE.md («prima di sostituire contenuto
-- esistente deve essere registrato un backup») ma non esisteva il posto dove
-- metterlo: una sovrascrittura era una perdita definitiva. Serve adesso perché
-- il superadmin può portare una Bibbia da un tenant all'altro, e sovrascrivere
-- il posizionamento di un cliente senza poter tornare indietro non è
-- un'operazione che si offre.
--
-- Una riga per ogni contenuto sostituito, col motivo e con chi l'ha fatto: chi
-- gestisce account altrui deve poter rispondere a «com'era prima».
--
-- La tabella NON ha la colonna `brand` per caso: è quella del brand a cui il
-- contenuto apparteneva, e va aggiunta a `TABELLE` in audit-tenant.py.
--
-- Applicazione: già applicata via MCP (apply_migration).
-- Rollback: drop table bibbia_versions;
create table if not exists bibbia_versions (
  id         bigserial primary key,
  brand      text not null,
  path       text not null,
  folder_id  bigint,
  title      text,
  -- Il contenuto PRECEDENTE: è questo che si recupera.
  content    text not null,
  -- Perché è stato sostituito (es. «bibbia ricevuta da onyx»).
  motivo     text,
  attore     text,
  creato_il  timestamptz not null default now()
);

create index if not exists bibbia_versions_brand on bibbia_versions (brand, path, creato_il desc);

alter table bibbia_versions enable row level security;
revoke all on bibbia_versions from anon, authenticated;
