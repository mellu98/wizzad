-- Track'em — tracking first-party e attribuzione degli ordini alle campagne.
--
-- Il browser del negozio manda gli eventi al collector di Jarvis (dominio
-- proprio, quindi niente adblock su un dominio di terze parti); il server li
-- deduplica, li inoltra alle piattaforme ads e li lega agli ordini reali.
--
-- Nessun numero calcolato viene scritto in tabella: ROAS, CPA e accuratezza
-- stanno nelle view, come tutto il resto del P&L.

-- ─────────────────────────────────────────────────────────────
-- Visitatori: identità first-party persistente.
-- ─────────────────────────────────────────────────────────────
create table if not exists trackem_visitors (
  id              bigserial primary key,
  brand           text not null default 'onyx',
  visitor_id      text not null,
  first_seen_at   timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  sessions_count  integer not null default 0,
  country         text,
  device          text,
  user_agent      text,
  unique (brand, visitor_id)
);

-- ─────────────────────────────────────────────────────────────
-- Sessioni: una visita, con la sorgente da cui è arrivata.
-- source è normalizzata (meta/google/tiktok/organic/referral/direct)
-- perché è la dimensione su cui si attribuisce il fatturato.
-- ─────────────────────────────────────────────────────────────
create table if not exists trackem_sessions (
  id             bigserial primary key,
  brand          text not null default 'onyx',
  session_id     text not null,
  visitor_id     text not null,
  started_at     timestamptz not null default now(),
  last_event_at  timestamptz not null default now(),
  landing_url    text,
  referrer       text,
  utm_source     text,
  utm_medium     text,
  utm_campaign   text,
  utm_content    text,
  utm_term       text,
  fbclid         text,
  ttclid         text,
  gclid          text,
  fbp            text,
  fbc            text,
  source         text not null default 'direct',
  campaign_id    text,
  adset_id       text,
  ad_id          text,
  country        text,
  device         text,
  user_agent     text,
  events_count   integer not null default 0,
  unique (brand, session_id)
);

create index if not exists trackem_sessions_started_idx on trackem_sessions (brand, started_at desc);
create index if not exists trackem_sessions_visitor_idx on trackem_sessions (brand, visitor_id, last_event_at desc);
create index if not exists trackem_sessions_campaign_idx on trackem_sessions (brand, campaign_id) where campaign_id is not null;

-- ─────────────────────────────────────────────────────────────
-- Eventi. event_id è la chiave naturale: arriva dal browser ed è lo
-- stesso id usato dal pixel, così Meta deduplica browser + server.
-- ─────────────────────────────────────────────────────────────
create table if not exists trackem_events (
  id           bigserial primary key,
  brand        text not null default 'onyx',
  event_id     text not null,
  event_name   text not null,
  session_id   text not null,
  visitor_id   text not null,
  occurred_at  timestamptz not null default now(),
  url          text,
  value        numeric,
  currency     text not null default 'EUR',
  order_ref    text,
  props        jsonb not null default '{}'::jsonb,
  forwarded    jsonb not null default '{}'::jsonb,
  unique (brand, event_id)
);

create index if not exists trackem_events_occurred_idx on trackem_events (brand, occurred_at desc);
create index if not exists trackem_events_session_idx on trackem_events (brand, session_id, occurred_at);
create index if not exists trackem_events_name_idx on trackem_events (brand, event_name, occurred_at desc);
create index if not exists trackem_events_order_idx on trackem_events (brand, order_ref) where order_ref is not null;

-- ─────────────────────────────────────────────────────────────
-- Attribuzione: un ordine → una sorgente. Chiave naturale order_ref,
-- così rigirare il motore è idempotente e non duplica nulla.
-- matched_by dice ONESTAMENTE come è stato agganciato: un match debole
-- resta visibile invece di travestirsi da certezza.
-- ─────────────────────────────────────────────────────────────
create table if not exists trackem_attribution (
  id                bigserial primary key,
  brand             text not null default 'onyx',
  order_ref         text not null,
  order_id          bigint references orders(id) on delete cascade,
  order_created_at  timestamptz,
  revenue           numeric not null default 0,
  session_id        text,
  visitor_id        text,
  source            text not null default 'direct',
  campaign_id       text,
  adset_id          text,
  ad_id             text,
  utm_source        text,
  utm_campaign      text,
  click_id          text,
  model             text not null default 'last_click',
  matched_by        text not null default 'none',
  attributed_at     timestamptz not null default now(),
  unique (brand, order_ref)
);

create index if not exists trackem_attribution_date_idx on trackem_attribution (brand, order_created_at desc);
create index if not exists trackem_attribution_campaign_idx on trackem_attribution (brand, campaign_id) where campaign_id is not null;

-- ─────────────────────────────────────────────────────────────
-- VIEW — qui vivono i numeri calcolati.
-- Le date sono aggregate in Europe/Rome, come il resto del P&L.
-- ─────────────────────────────────────────────────────────────

-- Traffico giornaliero e funnel.
create or replace view v_trackem_daily as
with ev as (
  select
    brand,
    (occurred_at at time zone 'Europe/Rome')::date as giorno,
    event_name,
    session_id,
    visitor_id
  from trackem_events
)
select
  brand,
  giorno,
  count(distinct visitor_id)                                            as visitatori,
  count(distinct session_id)                                            as sessioni,
  count(*) filter (where event_name = 'page_view')                      as page_view,
  count(*) filter (where event_name = 'view_content')                   as view_content,
  count(*) filter (where event_name = 'add_to_cart')                    as add_to_cart,
  count(*) filter (where event_name = 'initiate_checkout')              as initiate_checkout,
  count(*) filter (where event_name = 'purchase')                       as purchase
from ev
group by brand, giorno;

-- Fatturato attribuito per giorno e sorgente.
create or replace view v_trackem_source_daily as
select
  brand,
  (order_created_at at time zone 'Europe/Rome')::date as giorno,
  source,
  campaign_id,
  count(*)                                            as ordini,
  sum(revenue)                                        as revenue,
  count(*) filter (where matched_by = 'click_id')     as match_forte
from trackem_attribution
where order_created_at is not null
group by brand, giorno, source, campaign_id;

-- Performance per campagna: spesa reale contro fatturato attribuito.
-- Il join è su campaign_id, quindi richiede che gli URL delle ads portino
-- l'id campagna (vedi la pagina di setup).
create or replace view v_trackem_campaign_performance as
with spesa as (
  select brand, date as giorno, campaign_id, sum(spend) as spend
  from ad_spend_daily
  group by brand, date, campaign_id
),
resa as (
  select
    brand,
    (order_created_at at time zone 'Europe/Rome')::date as giorno,
    campaign_id,
    count(*)     as ordini,
    sum(revenue) as revenue
  from trackem_attribution
  where order_created_at is not null and campaign_id is not null
  group by brand, giorno, campaign_id
)
select
  coalesce(s.brand, r.brand)             as brand,
  coalesce(s.giorno, r.giorno)           as giorno,
  coalesce(s.campaign_id, r.campaign_id) as campaign_id,
  coalesce(s.spend, 0)                   as spend,
  coalesce(r.ordini, 0)                  as ordini,
  coalesce(r.revenue, 0)                 as revenue,
  case when coalesce(s.spend, 0) > 0
       then round(coalesce(r.revenue, 0) / s.spend, 2) end as roas,
  case when coalesce(r.ordini, 0) > 0
       then round(coalesce(s.spend, 0) / r.ordini, 2) end  as cpa
from spesa s
full outer join resa r
  on s.brand = r.brand and s.giorno = r.giorno and s.campaign_id = r.campaign_id;

-- Accuratezza: quanta parte degli ordini reali Track'em riesce ad agganciare
-- a una sessione. È la metrica che dice se il tracking sta funzionando.
create or replace view v_trackem_accuracy as
with ordini as (
  select
    brand,
    (created_at at time zone 'Europe/Rome')::date as giorno,
    count(*) as ordini_totali
  from orders
  group by brand, giorno
),
tracciati as (
  select
    brand,
    (order_created_at at time zone 'Europe/Rome')::date as giorno,
    count(*) filter (where matched_by <> 'none') as ordini_attribuiti,
    count(*) filter (where matched_by = 'click_id') as match_forte
  from trackem_attribution
  where order_created_at is not null
  group by brand, giorno
)
select
  o.brand,
  o.giorno,
  o.ordini_totali,
  coalesce(t.ordini_attribuiti, 0) as ordini_attribuiti,
  coalesce(t.match_forte, 0)       as match_forte,
  case when o.ordini_totali > 0
       then round(100.0 * coalesce(t.ordini_attribuiti, 0) / o.ordini_totali, 1)
       else 0 end                  as accuratezza_pct
from ordini o
left join tracciati t on t.brand = o.brand and t.giorno = o.giorno;
