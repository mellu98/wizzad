-- ============================================================
-- Migration 0002 — impostazioni connettori (pagina Integrazioni)
--
-- Conserva le API key dei connettori (Shopify, Meta, WiDrop) in modo che
-- siano modificabili dall'app. RLS attivo SENZA policy: solo la service
-- role (che bypassa RLS) può leggere/scrivere. Il browser non vede mai i
-- segreti in chiaro: la UI li mostra sempre mascherati.
-- ============================================================

create table integration_settings (
  connector          text primary key
                       check (connector in ('shopify', 'meta', 'widrop')),
  secrets            jsonb not null default '{}'::jsonb,  -- token/api key (sensibili)
  config             jsonb not null default '{}'::jsonb,  -- domain/account_id/base_url (non sensibili)
  last_check_at      timestamptz,
  last_check_ok      boolean,
  last_check_detail  text,
  updated_at         timestamptz not null default now()
);

alter table integration_settings enable row level security;
-- Nessuna policy: nessun accesso per anon/authenticated. Solo service role.

insert into integration_settings (connector)
values ('shopify'), ('meta'), ('widrop')
on conflict do nothing;
