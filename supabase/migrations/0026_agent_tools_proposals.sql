-- 0026_agent_tools_proposals
-- Primo strato di "azioni reali" per gli agenti: le proposte di contenuto per
-- la Bibbia vengono depositate qui (mai scritte direttamente nella Bibbia).
-- Il CEO approva → il contenuto viene copiato nella sezione. Rispetta la regola
-- "gli agenti non scrivono mai nella Bibbia".
create table if not exists bibbia_proposals (
  id bigint generated always as identity primary key,
  brand text not null default 'onyx',
  section_path text not null,            -- es. 01-product, 02-avatar
  section_title text,                    -- etichetta leggibile
  title text not null,
  proposed_content text not null,
  rationale text,
  source_task_id bigint,
  source_agent text,
  status text not null default 'pending', -- pending | approved | rejected
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists idx_bibbia_proposals_status on bibbia_proposals(brand, status, created_at desc);
