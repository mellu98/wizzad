-- ============================================================
-- Migration 0017 — Metric Foundation
--
-- Vocabolario comune per tutte le metriche della piattaforma.
-- NESSUNA metrica economica qui: solo infrastruttura.
--
-- Crea:
--   1. rome_date(timestamptz)            — data canonica Europe/Rome
--   2. component_catalog                 — 11 famiglie di costo attese
--                                          (global / brand / store override)
--   3. get_catalog_components()          — resolver del catalogo
--   4. ingestion_runs                    — log run di ingestione (freshness reale)
--   5. source_freshness_config           — soglie di staleness per sorgente
--   6. v_source_freshness                — freshness derivata SOLO da run reali
--   7. metric_confidence(jsonb)          — score sintetico 0..100 centralizzato
--   8. COMMENT sugli oggetti legacy      — solo metadati, zero comportamento
--
-- REGOLE DI PIATTAFORMA (vincolanti per view/UI/agenti futuri):
--   • "CPD" è riservato alle Acquisition Cohort (v_cpd_cohort_*).
--   • Il confidence score DESCRIVE l'affidabilità, NON modifica MAI i valori
--     economici (niente "CPD × confidence" o simili).
--   • Nessuna freshness inventata: se una sorgente non scrive ingestion_runs,
--     semplicemente non compare in v_source_freshness.
--
-- Additiva e non distruttiva: non modifica view, tabelle o dati esistenti.
-- I COMMENT su cost_rules/get_cost/v_daily_pnl/v_monthly_pnl/v_orders sono
-- metadati di documentazione (nessun trigger, nessun blocco scritture).
-- ============================================================

-- necessaria per il vincolo di non-sovrapposizione del catalogo
create extension if not exists btree_gist;

-- ------------------------------------------------------------
-- 1. rome_date — l'aggregazione giornaliera canonica è Europe/Rome.
--    Tutte le NUOVE view devono usare questa funzione, mai ts::date (UTC).
--    Le view legacy restano UTC fino alla migrazione dedicata (M1B).
-- ------------------------------------------------------------
create function rome_date(p_ts timestamptz) returns date
language sql immutable parallel safe as $$
  select (p_ts at time zone 'Europe/Rome')::date
$$;

comment on function rome_date(timestamptz) is
  'Data canonica Europe/Rome per aggregazione giornaliera. Obbligatoria nelle nuove view.';

-- ------------------------------------------------------------
-- 2. component_catalog — le famiglie di costo che il sistema si ASPETTA.
--    Serve per: configured/missing components, confidence factors, UI config.
--    NON contiene importi economici (quelli stanno in cost_components).
--
--    Override: (brand null, store null) = default globale;
--              brand valorizzato       = override brand;
--              brand+store valorizzati = override store (il più specifico).
--    Risoluzione: store > brand > global (get_catalog_components).
--    La riga vincente con enabled=false DISABILITA la famiglia a quel livello
--    (l'override può spegnere, non si fa fallback al livello meno specifico).
--    expected=false = famiglia tracciata ma non conteggiata nei missing.
--
--    Le 11 famiglie coincidono con l'enum component_type di cost_components
--    (0014). 'advertising' è escluso di proposito: è un fatto
--    (ad_spend_daily), non un costo configurato.
-- ------------------------------------------------------------
create table component_catalog (
  id             bigint generated always as identity primary key,
  brand          text references brands(id),   -- null = default globale
  store_id       text,                          -- override futuro per store
  component_type text not null check (component_type in (
    'cogs', 'fulfillment', 'shipping', 'giacenza', 'reso', 'riconsegna',
    'fee_cod', 'fee_payment', 'packaging', 'operating', 'other_variable'
  )),
  label          text not null,
  description    text,
  criticality    text not null check (criticality in ('critical', 'important', 'minor')),
  expected       boolean not null default true,
  enabled        boolean not null default true,
  valid_from     date not null,
  valid_to       date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint component_catalog_validity_ck check (valid_to is null or valid_to >= valid_from),
  -- un override store deve dichiarare anche il brand
  constraint component_catalog_store_ck    check (store_id is null or brand is not null),
  -- niente duplicati attivi per la stessa combinazione e finestra di validità
  constraint component_catalog_no_overlap exclude using gist (
    component_type with =,
    (coalesce(brand, ''))    with =,
    (coalesce(store_id, '')) with =,
    daterange(valid_from, coalesce(valid_to, 'infinity'::date), '[]') with &&
  )
);

create index component_catalog_lookup_idx on component_catalog (component_type, brand, valid_from);

alter table component_catalog enable row level security;

-- ------------------------------------------------------------
-- 3. get_catalog_components — risolve il catalogo per (brand, store, data).
--    Una riga per component_type: vince la più specifica
--    (store > brand > global), poi valid_from DESC, id DESC (determinismo).
--    Ritorna anche enabled: il chiamante filtra enabled/expected.
-- ------------------------------------------------------------
create function get_catalog_components(
  p_brand text,
  p_date  date,
  p_store text default null
) returns table (
  component_type text,
  label          text,
  criticality    text,
  expected       boolean,
  enabled        boolean,
  source_level   text     -- 'store' | 'brand' | 'global'
) language sql stable as $$
  select distinct on (c.component_type)
    c.component_type, c.label, c.criticality, c.expected, c.enabled,
    case when c.store_id is not null then 'store'
         when c.brand    is not null then 'brand'
         else 'global' end
  from component_catalog c
  where c.valid_from <= p_date
    and (c.valid_to is null or c.valid_to >= p_date)
    and (c.brand    is null or c.brand    = p_brand)
    and (c.store_id is null or c.store_id = p_store)
  order by c.component_type,
    (c.store_id is not null) desc,   -- store batte brand
    (c.brand    is not null) desc,   -- brand batte global
    c.valid_from desc,
    c.id desc
$$;

-- ------------------------------------------------------------
-- 4. ingestion_runs — ogni run di ingestione (cron, webhook, import manuale)
--    scrive qui. È l'UNICA fonte legittima di source freshness.
--    Sorgenti canoniche: 'shopify' | 'meta' | 'widrop' | 'csv_import'
--    (testo libero documentato, non enum: aggiungere una sorgente non deve
--    richiedere una migration).
-- ------------------------------------------------------------
create table ingestion_runs (
  id            bigint generated always as identity primary key,
  source        text not null check (length(source) > 0),
  brand         text references brands(id),   -- null = run multi-brand
  store_id      text,
  run_type      text not null check (run_type in ('scheduled', 'webhook', 'manual_import', 'backfill')),
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  status        text not null default 'running' check (status in ('running', 'success', 'partial', 'failed')),
  rows_read     int not null default 0 check (rows_read >= 0),
  rows_inserted int not null default 0 check (rows_inserted >= 0),
  rows_updated  int not null default 0 check (rows_updated >= 0),
  rows_failed   int not null default 0 check (rows_failed >= 0),
  error_message text,
  metadata      jsonb,
  created_at    timestamptz not null default now(),

  constraint ingestion_runs_finished_ck check (finished_at is null or finished_at >= started_at),
  -- una run 'running' non ha finished_at; una run conclusa lo ha sempre
  constraint ingestion_runs_status_ck check (
    (status = 'running' and finished_at is null)
    or (status <> 'running' and finished_at is not null)
  )
);

create index ingestion_runs_source_idx on ingestion_runs (source, brand, started_at desc);
create index ingestion_runs_status_idx on ingestion_runs (status) where status = 'running';

alter table ingestion_runs enable row level security;

-- ------------------------------------------------------------
-- 5. source_freshness_config — soglie di staleness PER SORGENTE
--    (configurazione operativa, non hardcodata nella view).
-- ------------------------------------------------------------
create table source_freshness_config (
  source          text primary key,
  -- null = nessuna soglia automatica (is_stale resta sconosciuto)
  max_age_minutes int check (max_age_minutes is null or max_age_minutes > 0),
  note            text,
  updated_at      timestamptz not null default now()
);

alter table source_freshness_config enable row level security;

-- Soglie proposte (configurazione, NON dati finanziari):
--   shopify/meta: sync giornaliera 06:00 → stale oltre 26h;
--   widrop: webhook event-driven, possono passare giorni senza eventi → 72h.
insert into source_freshness_config (source, max_age_minutes, note) values
  ('shopify',    1560, 'daily-sync 06:00 Europe/Rome + margine → 26h'),
  ('meta',       1560, 'daily-sync 06:00 Europe/Rome + margine → 26h'),
  ('widrop',     4320, 'webhook event-driven: 72h senza eventi = sospetto'),
  ('csv_import', null, 'import manuale: nessuna soglia automatica')
on conflict (source) do nothing;

-- ------------------------------------------------------------
-- 6. v_source_freshness — derivata SOLO da run reali concluse.
--    • last_success_at: solo status success|partial (mai failed);
--    • last_attempt_at/last_status: ultima run qualunque;
--    • is_stale: true se nessun successo, oppure età > soglia configurata;
--      null se la sorgente non ha soglia configurata (sconosciuto ≠ fresco).
--    Nessuna riga per sorgenti che non scrivono ingestion_runs:
--    niente freshness inventata.
-- ------------------------------------------------------------
create view v_source_freshness as
with latest_attempt as (
  select distinct on (source, brand)
    source, brand, started_at, status
  from ingestion_runs
  order by source, brand, started_at desc, id desc
),
latest_success as (
  select source, brand, max(finished_at) as last_success_at
  from ingestion_runs
  where status in ('success', 'partial')
  group by 1, 2
)
select
  a.source,
  a.brand,
  s.last_success_at,
  a.started_at as last_attempt_at,
  a.status     as last_status,
  floor(extract(epoch from (now() - s.last_success_at)) / 60)::int as age_minutes,
  cfg.max_age_minutes,
  case
    when s.last_success_at is null then true
    when cfg.max_age_minutes is null then null
    else extract(epoch from (now() - s.last_success_at)) / 60 > cfg.max_age_minutes
  end as is_stale
from latest_attempt a
left join latest_success s
  on s.source = a.source and s.brand is not distinct from a.brand
left join source_freshness_config cfg on cfg.source = a.source;

-- ------------------------------------------------------------
-- 7. metric_confidence — UNICA implementazione dello score 0..100.
--    Contratto input: array jsonb di fattori
--      [{"factor":"missing_cogs","value":"...","penalty":20}, ...]
--    Formula v1: greatest(0, least(100, 100 - Σ penalty)).
--    • null / jsonb null  → 100 (nessun fattore dichiarato);
--    • non-array          → null (segnala uso scorretto, non inventa 100);
--    • penalty negativa   → trattata come 0 (niente bonus);
--    • penalty assente    → 0 per quel fattore.
--    Il chiamante espone SEMPRE sia lo score sia p_factors accanto
--    (confidence, confidence_factors). Lo score NON modifica MAI i valori
--    economici: descrive soltanto quanto il risultato è affidabile.
-- ------------------------------------------------------------
create function metric_confidence(p_factors jsonb) returns int
language sql immutable parallel safe as $$
  select case
    when p_factors is null or jsonb_typeof(p_factors) = 'null' then 100
    when jsonb_typeof(p_factors) <> 'array' then null
    else greatest(0, least(100, round(
      100 - coalesce((
        select sum(greatest(coalesce((f ->> 'penalty')::numeric, 0), 0))
        from jsonb_array_elements(p_factors) f
      ), 0)
    )))::int
  end
$$;

comment on function metric_confidence(jsonb) is
  'Confidence 0..100 = 100 - somma penalità (floor 0). Descrive affidabilità: '
  'NON deve mai moltiplicare/modificare valori economici.';

-- ------------------------------------------------------------
-- 8. Seed component_catalog — SOLO famiglie e criticality, nessun importo.
--    valid_from 2020-01-01: copre tutto lo storico esistente.
--    Idempotente (NOT EXISTS sul default globale per component_type).
-- ------------------------------------------------------------
insert into component_catalog (brand, store_id, component_type, label, criticality, expected, enabled, valid_from)
select null, null, s.component_type, s.label, s.criticality, true, true, date '2020-01-01'
from (values
  ('cogs',           'Costo del venduto (COGS)', 'critical'),
  ('shipping',       'Spedizione',               'critical'),
  ('fulfillment',    'Fulfillment',              'important'),
  ('giacenza',       'Giacenza',                 'important'),
  ('reso',           'Reso',                     'important'),
  ('riconsegna',     'Riconsegna',               'important'),
  ('fee_cod',        'Fee contrassegno',         'important'),
  ('fee_payment',    'Fee pagamento',            'important'),
  ('packaging',      'Packaging',                'minor'),
  ('operating',      'Costi operativi',          'minor'),
  ('other_variable', 'Altri costi variabili',    'minor')
) as s(component_type, label, criticality)
where not exists (
  select 1 from component_catalog x
  where x.component_type = s.component_type
    and x.brand is null and x.store_id is null
);

-- ------------------------------------------------------------
-- 9. Marcatura oggetti LEGACY (solo COMMENT: metadati, nessun trigger,
--    nessun blocco scritture, nessuna modifica di comportamento).
-- ------------------------------------------------------------
comment on table cost_rules is
  'LEGACY / READ ONLY — DO NOT ADD NEW RULES. Fonte ufficiale dei costi: '
  'cost_components (0014+). Migrazione delle view legacy prevista in M1B.';
comment on function get_cost(text, text, date) is
  'LEGACY — usato solo dalle view legacy (v_daily_pnl, v_orders, ...). '
  'Nuove metriche: get_applicable_cost_components (0016). Deprecazione in M1B.';
comment on view v_daily_pnl is
  'LEGACY — aggregazione UTC (non Europe/Rome) e cost engine cost_rules. '
  'Invariata per compatibilità UI; migrazione dedicata in M1B.';
comment on view v_monthly_pnl is
  'LEGACY — vedi v_daily_pnl. Migrazione dedicata in M1B.';
comment on view v_orders is
  'LEGACY — margini per ordine su get_cost e date UTC. '
  'Sarà superseduta da v_order_economics (0018).';

-- ------------------------------------------------------------
-- Rollback:
--   drop view if exists v_source_freshness;
--   drop function if exists get_catalog_components(text, date, text);
--   drop function if exists metric_confidence(jsonb);
--   drop function if exists rome_date(timestamptz);
--   drop table if exists ingestion_runs;
--   drop table if exists source_freshness_config;
--   drop table if exists component_catalog;
--   comment on table cost_rules is null;
--   comment on function get_cost(text, text, date) is null;
--   comment on view v_daily_pnl is null;
--   comment on view v_monthly_pnl is null;
--   comment on view v_orders is null;
--   (btree_gist può restare installata: innocua e potenzialmente condivisa)
-- ------------------------------------------------------------
