-- ============================================================
-- Migration 0012 — connettori AI (Claude, KIE) + telefono su orders
--
-- - Estende integration_settings ai connettori 'claude' e 'kie'.
-- - ai_usage: monitoraggio consumo/costi KIE per modello/azione.
-- - orders.customer_name / customer_phone: base per l'aggancio automatico
--   WiDrop (match su telefono/nome invece che da screenshot).
-- ============================================================

-- 1) allarga il vincolo dei connettori
alter table integration_settings drop constraint if exists integration_settings_connector_check;
alter table integration_settings add constraint integration_settings_connector_check
  check (connector in ('shopify', 'meta', 'widrop', 'claude', 'kie'));

insert into integration_settings (connector)
values ('claude'), ('kie')
on conflict (connector) do nothing;

-- 2) consumo AI (KIE): una riga per generazione/azione
create table if not exists ai_usage (
  id          bigint generated always as identity primary key,
  provider    text not null default 'kie',      -- 'kie' | 'claude'
  model       text,                              -- es. 'flux', 'kling', ...
  action      text,                              -- 'image' | 'video' | 'flow' | 'chat'
  credits     numeric default 0,                 -- crediti KIE consumati
  cost_eur    numeric default 0,                 -- costo stimato in €
  tokens      integer,                           -- per Claude
  ref         text,                              -- id job/generazione esterno
  meta        jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists ai_usage_provider_created_idx on ai_usage (provider, created_at desc);
alter table ai_usage enable row level security;

-- 3) dati cliente su orders (per aggancio automatico WiDrop)
alter table orders add column if not exists customer_name text;
alter table orders add column if not exists customer_phone text;
create index if not exists orders_phone_idx on orders (brand, customer_phone);
