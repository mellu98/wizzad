-- Studio — fabbrica creativa, budget AI giornaliero e accesso MCP.
-- Spec: docs/studio-spec.md
--
-- Il budget non conta quello che e stato speso: PRENOTA prima di spendere.
-- Un job che non trova capienza non parte, e un job fallito rilascia la
-- prenotazione invece di consumare il tetto.

create table if not exists ai_budget (
  brand       text primary key,
  daily_cap   numeric not null default 0,
  autonomous  boolean not null default false,
  note        text,
  updated_at  timestamptz not null default now()
);
insert into ai_budget (brand, daily_cap) values ('onyx', 0) on conflict (brand) do nothing;

create table if not exists ai_spend (
  id          bigserial primary key,
  brand       text not null default 'onyx',
  day         date not null default (now() at time zone 'Europe/Rome')::date,
  provider    text not null,
  kind        text not null,
  ref         text,
  reserved    numeric not null default 0,
  actual      numeric,
  status      text not null default 'reserved' check (status in ('reserved','settled','released')),
  note        text,
  created_at  timestamptz not null default now(),
  settled_at  timestamptz
);
create index if not exists ai_spend_day_idx on ai_spend (brand, day, status);
create index if not exists ai_spend_ref_idx on ai_spend (ref) where ref is not null;

-- L'avatar non e un parametro di prompt: e il record che garantisce lo stesso
-- personaggio in ogni clip e in ogni campagna.
create table if not exists studio_avatars (
  id              bigserial primary key,
  brand           text not null default 'onyx',
  name            text not null,
  description     text,
  reference_urls  text[] not null default '{}',
  seed            text,
  voice_id        text,
  voice_name      text,
  status          text not null default 'active',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (brand, name)
);

create table if not exists studio_projects (
  id             bigserial primary key,
  brand          text not null default 'onyx',
  name           text not null,
  angle          text,
  brief          text,
  reference_url  text,
  aspect_ratio   text not null default '9:16',
  avatar_id      bigint references studio_avatars(id) on delete set null,
  voice_id       text,
  status         text not null default 'draft' check (status in ('draft','producing','ready','published','archived')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists studio_projects_brand_idx on studio_projects (brand, status, created_at desc);

create table if not exists studio_scenes (
  id               bigserial primary key,
  brand            text not null default 'onyx',
  project_id       bigint not null references studio_projects(id) on delete cascade,
  idx              integer not null,
  beat             text,
  speech           text,
  prompt           text,
  start_image_url  text,
  end_image_url    text,
  duration_s       integer not null default 8,
  model            text,
  video_url        text,
  status           text not null default 'draft' check (status in ('draft','generating','done','error')),
  error            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (project_id, idx)
);

create table if not exists studio_assets (
  id          bigserial primary key,
  brand       text not null default 'onyx',
  project_id  bigint references studio_projects(id) on delete cascade,
  scene_id    bigint references studio_scenes(id) on delete set null,
  kind        text not null check (kind in ('image','video','audio','frame')),
  url         text not null,
  source      text not null default 'generated',
  prompt      text,
  model       text,
  meta        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists studio_assets_project_idx on studio_assets (brand, project_id, created_at desc);

create table if not exists studio_jobs (
  id             bigserial primary key,
  brand          text not null default 'onyx',
  project_id     bigint references studio_projects(id) on delete cascade,
  scene_id       bigint references studio_scenes(id) on delete set null,
  provider       text not null,
  kind           text not null,
  model          text,
  input          jsonb not null default '{}'::jsonb,
  external_id    text,
  status         text not null default 'queued' check (status in ('queued','running','done','error','cancelled')),
  progress       integer not null default 0,
  output         jsonb,
  error          text,
  cost_estimate  numeric not null default 0,
  cost_actual    numeric,
  spend_id       bigint references ai_spend(id) on delete set null,
  created_at     timestamptz not null default now(),
  started_at     timestamptz,
  finished_at    timestamptz
);
create index if not exists studio_jobs_status_idx on studio_jobs (brand, status, created_at desc);
create index if not exists studio_jobs_external_idx on studio_jobs (external_id) where external_id is not null;

-- Chiavi MCP: da qui entra il Claude del CEO.
create table if not exists mcp_keys (
  id           bigserial primary key,
  brand        text not null default 'onyx',
  name         text not null,
  token        text not null unique,
  scopes       text[] not null default '{read}',
  last_used_at timestamptz,
  uses         integer not null default 0,
  revoked      boolean not null default false,
  created_at   timestamptz not null default now()
);

create or replace view v_ai_budget_today as
select
  b.brand,
  b.daily_cap,
  b.autonomous,
  coalesce(sum(s.reserved) filter (where s.status = 'reserved'), 0) as prenotato,
  coalesce(sum(coalesce(s.actual, s.reserved)) filter (where s.status = 'settled'), 0) as speso,
  greatest(b.daily_cap
    - coalesce(sum(s.reserved) filter (where s.status = 'reserved'), 0)
    - coalesce(sum(coalesce(s.actual, s.reserved)) filter (where s.status = 'settled'), 0), 0) as residuo,
  count(s.id) filter (where s.status = 'settled') as operazioni_oggi
from ai_budget b
left join ai_spend s
  on s.brand = b.brand and s.day = (now() at time zone 'Europe/Rome')::date
group by b.brand, b.daily_cap, b.autonomous;
