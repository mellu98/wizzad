-- La spesa Claude, voce per voce e con due riscontri.
--
-- ai_usage esisteva ma non rispondeva alla domanda «quanto sto spendendo»:
-- niente brand (tutto anonimo), token in un totale unico (imprezzabile:
-- l'output costa 5 volte l'input) e cost_eur fermo al default 0 — che non è
-- «gratis», è «non registrato» spacciato per gratis.
--
-- I prezzi stanno in tabella (llm_prezzi), non nel codice: stessa regola di
-- cost_rules e billing_plans. Cambiare un listino non è un deploy. I token
-- sono quelli REALI restituiti dal provider; il costo è token × listino —
-- realistico e dichiarato, il numero definitivo resta la fattura Anthropic.
--
-- Rollback:
--   drop view if exists v_ai_usage_daily;
--   drop table if exists llm_prezzi;
--   alter table ai_usage alter column cost_eur set default 0;
--   alter table ai_usage drop column if exists brand,
--     drop column if exists input_tokens, drop column if exists output_tokens;

alter table ai_usage add column if not exists brand text;
alter table ai_usage add column if not exists input_tokens integer;
alter table ai_usage add column if not exists output_tokens integer;

-- Lo storico è single-tenant per costruzione: quando queste righe sono nate
-- esisteva solo onyx.
update ai_usage set brand = 'onyx' where brand is null;

-- Un costo non registrato è NULL, non 0: lo 0 si somma e mente.
alter table ai_usage alter column cost_eur drop default;
update ai_usage set cost_eur = null where cost_eur = 0 and input_tokens is null;

create index if not exists idx_ai_usage_brand_giorno on ai_usage (brand, created_at);

-- Il listino: € per 1 MILIONE di token. Seed = prezzi Anthropic correnti in
-- USD convertiti a 0.92 €/$; chi aggiorna il listino aggiorna QUI, non il
-- codice. Un modello assente dal listino produce costo NULL, mai inventato.
create table if not exists llm_prezzi (
  model text primary key,
  eur_in numeric not null,
  eur_out numeric not null,
  updated_at timestamptz not null default now()
);
alter table llm_prezzi enable row level security;

insert into llm_prezzi (model, eur_in, eur_out) values
  ('claude-sonnet-5',  1.84,  9.20),
  ('claude-sonnet-4-6', 2.76, 13.80),
  ('claude-opus-4-8',  4.60, 23.00),
  ('claude-opus-5',    4.60, 23.00),
  ('claude-fable-5',   9.20, 46.00),
  ('claude-haiku-4-5', 0.92,  4.60)
on conflict (model) do nothing;

-- La spesa per giorno (Europe/Rome), brand e fonte: la view che risponde a
-- «quanto sto spendendo, per ogni singola cosa». senza_prezzo dichiara le
-- righe che il listino non copre invece di sommarle a zero.
create or replace view v_ai_usage_daily with (security_invoker = on) as
select
  brand,
  (created_at at time zone 'Europe/Rome')::date as giorno,
  provider,
  action,
  model,
  count(*) as chiamate,
  coalesce(sum(input_tokens), 0) as input_tokens,
  coalesce(sum(output_tokens), 0) as output_tokens,
  sum(cost_eur) as costo_eur,
  count(*) filter (where cost_eur is null) as senza_prezzo
from ai_usage
group by 1, 2, 3, 4, 5;
