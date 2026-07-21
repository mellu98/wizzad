-- 0027_claude_keys
-- Più chiavi API Claude, con nome e modello. Una è "attiva": tutto ciò che
-- Hermes esegue usa la chiave attiva. Ogni run registra con quale chiave è
-- stato pagato (credential), così si traccia la spesa per chiave e per task.
create table if not exists claude_keys (
  id bigint generated always as identity primary key,
  name text not null,
  api_key text not null,
  model text not null default 'claude-sonnet-5',
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

alter table hermes_runs add column if not exists credential text;

create or replace view v_key_spend as
select
  coalesce(credential, '(default)') as credential,
  count(*)::int                      as runs,
  coalesce(sum(total_tokens), 0)::bigint as tokens,
  coalesce(sum(cost_eur), 0)::numeric    as cost_eur
from hermes_runs
group by coalesce(credential, '(default)');

-- Migra la chiave già configurata (integration_settings) come chiave attiva.
insert into claude_keys (name, api_key, model, is_active)
select 'Principale', s.secrets->>'api_key',
       coalesce(nullif(s.config->>'model', ''), 'claude-sonnet-5'), true
from integration_settings s
where s.connector = 'claude'
  and coalesce(s.secrets->>'api_key', '') <> ''
  and not exists (select 1 from claude_keys);
