-- ============================================================
-- Migration 0013 — infrastruttura agenti AI + chat
--
-- - agent_runs: log esecuzioni agenti (stato, costo, esito)
-- - agent_insights: insight/alert generati dagli agenti (con suggerimento)
-- - agent_questions: domande degli agenti all'utente (human-in-the-loop)
-- - agent_proposals: azioni proposte in attesa di approvazione
-- - chat_messages: storico chat "chiedi al software"
-- RLS attiva senza policy = accesso solo service-role (come le altre).
-- ============================================================

create table agent_runs (
  id          bigint generated always as identity primary key,
  agent       text not null,
  status      text not null default 'running'
              check (status in ('running','done','error')),
  summary     text,
  error       text,
  tokens      integer,
  cost_eur    numeric default 0,
  meta        jsonb,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index on agent_runs (agent, started_at desc);
alter table agent_runs enable row level security;

create table agent_insights (
  id          bigint generated always as identity primary key,
  agent       text not null,
  severity    text not null default 'info'
              check (severity in ('info','warn','crit')),
  title       text not null,
  body        text,
  suggestion  text,
  status      text not null default 'open'
              check (status in ('open','dismissed','resolved')),
  run_id      bigint references agent_runs(id),
  created_at  timestamptz not null default now()
);
create index on agent_insights (status, created_at desc);
alter table agent_insights enable row level security;

create table agent_questions (
  id          bigint generated always as identity primary key,
  agent       text not null,
  question    text not null,
  answer      text,
  status      text not null default 'open'
              check (status in ('open','answered')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz
);
alter table agent_questions enable row level security;

create table agent_proposals (
  id          bigint generated always as identity primary key,
  agent       text not null,
  title       text not null,
  description text,
  action      jsonb,
  status      text not null default 'pending'
              check (status in ('pending','approved','rejected','executed')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
alter table agent_proposals enable row level security;

create table chat_messages (
  id          bigint generated always as identity primary key,
  role        text not null check (role in ('user','assistant')),
  content     text not null,
  tokens      integer,
  created_at  timestamptz not null default now()
);
alter table chat_messages enable row level security;
