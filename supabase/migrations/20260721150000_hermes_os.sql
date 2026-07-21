-- Modulo Hermes in dashboard (APPLICATA via MCP il 2026-07-21).
-- Tabelle: hermes_events, hermes_messages, hermes_plans, hermes_tasks,
-- hermes_knowledge, hermes_skills. RLS service-role-only.
-- Seed: piano "Onboarding ONYX" + 4 task reali, evento+messaggio di benvenuto,
-- 7 skill SOP copiate da hermes/.claude/skills (fonte editabile = DB,
-- mirror = repo). Rollback: drop delle 6 tabelle hermes_*.
-- DDL completo: vedi apply_migration 'hermes_os' nella storia migrazioni
-- Supabase; questo file è il riferimento nel repo.

create table hermes_events (
  id bigint generated always as identity primary key,
  brand text not null references brands(id),
  kind text not null check (kind in ('task_done','info','improvement','plan','escalation','knowledge')),
  title text not null, body text, ref jsonb,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create table hermes_messages (
  id bigint generated always as identity primary key,
  brand text not null references brands(id),
  role text not null check (role in ('ceo','hermes')),
  content text not null, tokens int,
  created_at timestamptz not null default now()
);
create table hermes_plans (
  id bigint generated always as identity primary key,
  brand text not null references brands(id),
  name text not null, description text, settings jsonb,
  status text not null default 'draft' check (status in ('draft','active','paused','done')),
  created_at timestamptz not null default now(), activated_at timestamptz
);
create table hermes_tasks (
  id bigint generated always as identity primary key,
  brand text not null references brands(id),
  plan_id bigint references hermes_plans(id),
  title text not null, brief text, agent text, skill text,
  status text not null default 'todo' check (status in ('todo','in_progress','review','done','blocked')),
  priority int not null default 2 check (priority between 1 and 3),
  estimate_eur numeric, actual_eur numeric, output text, how text,
  feedback_rating text check (feedback_rating is null or feedback_rating in ('ok','ko')),
  feedback_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), done_at timestamptz
);
create table hermes_knowledge (
  id bigint generated always as identity primary key,
  brand text references brands(id), target_skill text,
  kind text not null check (kind in ('sop','script','nota','link')),
  title text not null, content text not null,
  status text not null default 'nuovo' check (status in ('nuovo','integrato')),
  created_at timestamptz not null default now()
);
create table hermes_skills (
  id bigint generated always as identity primary key,
  name text not null unique, description text not null,
  body text not null default '', version int not null default 1,
  updated_at timestamptz not null default now()
);
-- (indici + RLS + seed: vedi storia migrazioni Supabase)

-- ---- hermes_chat_threads (APPLICATA via MCP il 2026-07-21) ----
-- create table hermes_conversations (id, brand, title, created_at, updated_at) + RLS;
-- alter table hermes_messages add column conversation_id references hermes_conversations;
-- messaggi esistenti migrati nella conversazione 'Benvenuto'.

-- ---- hermes_knowledge_processing (APPLICATA via MCP il 2026-07-21) ----
-- hermes_knowledge: + proposed_* colonne, status ammette analizzato/scartato.
-- + hermes_skill_versions per rollback delle skill.

-- ---- hermes_runs_telemetry (APPLICATA via MCP il 2026-07-21) ----
-- hermes_runs: telemetria per azione (task_id, kind, route, model, status,
--   input/output/total_tokens, cost_eur, input_summary, output_summary,
--   error, started_at, finished_at). hermes_knowledge + task_id.
