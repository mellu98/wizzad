-- ============================================================
-- Migration 0018 — Acquisition Cohorts (il CPD ufficiale)
--
-- Il CPD della piattaforma deriva SOLO da queste view. Mission Control,
-- Piano, Forecast, Max CPA, Break-even e agenti usano queste (o layer
-- derivati), mai l'Ops Snapshot (0020, fotografia di periodo).
--
-- Crea:
--   1. criticality_penalty(text)   — mappa criticality → penalità confidence
--   2. cohort_config               — soglie di maturità configurabili
--   3. get_cohort_config(brand)    — risoluzione brand > global
--   4. v_widrop_event_dates        — date REALI per ordine dagli eventi webhook
--   5. v_order_economics           — LEDGER ATOMICO: una riga per ordine
--   6. v_cpd_cohort_daily          — CPD per coorte d'acquisizione (giorno)
--   7. v_cpd_cohort_weekly/monthly — aggregati (somme, MAI medie di CPD)
--
-- PRINCIPI:
--   • coorte = ordini per data di ACQUISIZIONE (rome_date(created_at));
--     i costi/le consegne dell'ordine seguono l'ordine, non il periodo.
--   • nessuna data inventata: evento WiDrop reale > cod_status_at (ultima
--     transizione, real~) > proxy dichiarato (carta) > null. date_basis
--     dichiara la fonte di ogni data.
--   • nessun costo assunto: unit cost NULL = famiglia non configurata →
--     0 nel totale + voce in missing_components (CPD PARZIALE dichiarato).
--   • confidence descrive l'affidabilità, NON modifica i valori economici.
--   • stati terminali: delivered, cancelled, returned.
--     NON terminali: pending, shipped, giacenza (può evolvere).
--   • consegna carta = PROXY su created_at (nessun tracking): esposto con
--     delivery_date_basis='card_created_proxy' e is_delivery_proxy=true.
--   • 'operating' (costo di periodo, fixed_monthly) è ESCLUSO dal ledger
--     per ordine: verrà allocato a livello di piano/P&L, non qui.
--   • expected_revenue = stima OTTIMISTICA (upper bound: assume consegna)
--     solo per ordini non terminali. Mai sommarla ai ricavi reali.
--   • v1 metodi supportati per componente: fixed_per_* e
--     percentage_of_payment; percentage_of_revenue/allocation arriveranno
--     con i casi d'uso (documentato, non silenziosamente ignorato in UI).
--
-- Additiva: nessun oggetto esistente modificato. Rollback in coda.
-- ============================================================

-- ------------------------------------------------------------
-- 1. criticality_penalty — UNICA mappa criticality → penalità confidence.
--    (critical 20, important 8, minor 2; documentata in docs/metrics-spec.md)
-- ------------------------------------------------------------
create function criticality_penalty(p_criticality text) returns int
language sql immutable parallel safe as $$
  select case p_criticality
    when 'critical'  then 20
    when 'important' then 8
    when 'minor'     then 2
    else 0 end
$$;

-- ------------------------------------------------------------
-- 2. cohort_config — soglie di maturità (configurabili, non hardcodate).
--    brand null = default globale; una riga per brand (override).
--
--    Default proposti (modificabili via UPDATE, motivazione nel note):
--      maturity_days=21           una giacenza COD si risolve in 2-3 settimane
--      matured_terminal_rate=0.95 coorte matura se >=95% ordini terminali
--      partial_terminal_rate=0.50 parzialmente matura se >=50%
--      max_unresolved_rate=0.10   matura per età solo se irrisolti <=10%
--      unresolved_after_days=15   ordine "unresolved" se non terminale da >15gg
-- ------------------------------------------------------------
create table cohort_config (
  id                    bigint generated always as identity primary key,
  brand                 text references brands(id),   -- null = globale
  maturity_days         int     not null default 21   check (maturity_days > 0),
  matured_terminal_rate numeric not null default 0.95 check (matured_terminal_rate between 0 and 1),
  partial_terminal_rate numeric not null default 0.50 check (partial_terminal_rate between 0 and 1),
  max_unresolved_rate   numeric not null default 0.10 check (max_unresolved_rate between 0 and 1),
  unresolved_after_days int     not null default 15   check (unresolved_after_days > 0),
  note                  text,
  updated_at            timestamptz not null default now(),
  constraint cohort_config_brand_uq unique nulls not distinct (brand),
  constraint cohort_config_rates_ck check (partial_terminal_rate <= matured_terminal_rate)
);

alter table cohort_config enable row level security;

insert into cohort_config (brand, note) values
  (null, 'Default globali proposti M1A: maturità COD ~3 settimane, matured >=95% terminali. Tarare con lo storico.')
on conflict do nothing;

-- risoluzione: riga del brand se esiste, altrimenti globale
create function get_cohort_config(p_brand text) returns cohort_config
language sql stable as $$
  select * from cohort_config
  where brand = p_brand or brand is null
  order by (brand is not null) desc
  limit 1
$$;

-- ------------------------------------------------------------
-- 4. v_widrop_event_dates — prima occorrenza di ogni stato dagli eventi
--    webhook (storico REALE, disponibile dal 2026-07-05). Permette anche di
--    vedere le giacenze TRANSITATE (ordine poi consegnato), invisibili al
--    solo cod_status corrente.
-- ------------------------------------------------------------
create view v_widrop_event_dates as
select
  m.shopify_id,
  m.brand,
  min(e.received_at) filter (where e.mapped_status = 'shipped')   as shipped_event_at,
  min(e.received_at) filter (where e.mapped_status = 'delivered') as delivered_event_at,
  min(e.received_at) filter (where e.mapped_status = 'giacenza')  as giacenza_event_at,
  min(e.received_at) filter (where e.mapped_status = 'returned')  as returned_event_at
from widrop_events e
join widrop_order_map m on m.widrop_id = e.order_ref
where e.matched
group by 1, 2;

-- ------------------------------------------------------------
-- 5. v_order_economics — LEDGER ATOMICO. Una riga per ordine.
-- ------------------------------------------------------------
create view v_order_economics as
with base as (
  select
    o.id, o.brand, o.shopify_id, o.order_number, o.channel,
    o.gross_total, o.cod_status, o.cod_status_at,
    rome_date(o.created_at) as acquisition_date,
    coalesce((select sum((li ->> 'qty')::numeric)
              from jsonb_array_elements(o.items) li), 1) as item_count,
    ev.shipped_event_at, ev.delivered_event_at,
    ev.giacenza_event_at, ev.returned_event_at
  from orders o
  left join v_widrop_event_dates ev
    on ev.shopify_id = o.shopify_id and ev.brand = o.brand
  where o.brand is not null
),
st as (
  select b.*,
    (b.channel = 'card' or b.cod_status in ('delivered','cancelled','returned')) as is_terminal,
    (b.channel = 'card' or b.cod_status = 'delivered')                           as is_delivered,
    (b.channel = 'cod' and b.cod_status = 'cancelled')                           as is_cancelled,
    (b.channel = 'cod' and b.cod_status = 'returned')                            as is_returned,
    -- giacenza VISSUTA: evento storico oppure stato corrente
    (b.channel = 'cod' and (b.giacenza_event_at is not null or b.cod_status = 'giacenza')) as had_giacenza,
    -- spedito: COD in stato shipped+; carta = PROXY (si assume evasione)
    (b.channel = 'card'
      or (b.channel = 'cod' and b.cod_status in ('shipped','delivered','giacenza','returned'))) as is_shipped,
    (current_date - b.acquisition_date) as cohort_age_days
  from base b
),
dt as (
  select s.*,
    -- payment: carta all'ordine; COD alla consegna (contrassegno)
    case when s.channel = 'card' then s.acquisition_date
         when s.is_delivered then coalesce(rome_date(s.delivered_event_at), rome_date(s.cod_status_at))
    end as payment_date,
    -- shipment: evento reale > stato corrente shipped > carta PROXY > null
    case when s.channel = 'cod' and s.shipped_event_at is not null then rome_date(s.shipped_event_at)
         when s.channel = 'cod' and s.cod_status = 'shipped'        then rome_date(s.cod_status_at)
         when s.channel = 'card'                                    then s.acquisition_date  -- PROXY
    end as shipment_date,
    -- delivery: carta PROXY; COD evento reale > cod_status_at
    case when s.channel = 'card' then s.acquisition_date  -- PROXY
         when s.channel = 'cod' and s.cod_status = 'delivered'
           then coalesce(rome_date(s.delivered_event_at), rome_date(s.cod_status_at))
    end as delivery_date,
    case when s.giacenza_event_at is not null then rome_date(s.giacenza_event_at)
         when s.cod_status = 'giacenza'       then rome_date(s.cod_status_at)
    end as failed_delivery_date,
    case when s.returned_event_at is not null then rome_date(s.returned_event_at)
         when s.cod_status = 'returned'       then rome_date(s.cod_status_at)
    end as return_date
  from st s
),
u as (
  select d.*,
    -- unit cost NULL = famiglia non configurata (≠ 0 configurato)
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'shipping',
       coalesce(d.shipment_date, d.acquisition_date), array['shipment'], d.channel) c
     where c.calculation_method like 'fixed_per%')                            as ship_raw,
    (select sum(c.percentage) from get_applicable_cost_components(d.brand,'fee_payment',
       coalesce(d.payment_date, d.acquisition_date), array['payment'], 'card') c
     where c.calculation_method = 'percentage_of_payment')                    as feecard_pct_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'fee_payment',
       coalesce(d.payment_date, d.acquisition_date), array['order'], 'card') c
     where c.calculation_method = 'fixed_per_order')                          as feecard_fix_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'fee_cod',
       coalesce(d.delivery_date, d.acquisition_date), array['delivery'], 'cod') c
     where c.calculation_method like 'fixed_per%')                            as feecod_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'giacenza',
       coalesce(d.failed_delivery_date, d.acquisition_date), array['failed_delivery'], 'cod') c
     where c.calculation_method like 'fixed_per%')                            as giac_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'cogs',
       coalesce(d.shipment_date, d.acquisition_date), array['order'], d.channel) c
     where c.calculation_method = 'fixed_per_order')                          as cogs_fix_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'cogs',
       coalesce(d.shipment_date, d.acquisition_date), array['item'], d.channel) c
     where c.calculation_method = 'fixed_per_item')                           as cogs_item_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'fulfillment',
       coalesce(d.shipment_date, d.acquisition_date), array['shipment','order'], d.channel) c
     where c.calculation_method like 'fixed_per%')                            as fulfill_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'packaging',
       coalesce(d.shipment_date, d.acquisition_date), array['shipment','order'], d.channel) c
     where c.calculation_method like 'fixed_per%')                            as pack_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'reso',
       coalesce(d.return_date, d.acquisition_date), array['return'], d.channel) c
     where c.calculation_method like 'fixed_per%')                            as reso_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'riconsegna',
       coalesce(d.delivery_date, d.acquisition_date), array['riconsegna'], d.channel) c
     where c.calculation_method like 'fixed_per%')                            as ricons_raw,
    (select sum(c.amount) from get_applicable_cost_components(d.brand,'other_variable',
       d.acquisition_date, array['order'], d.channel) c
     where c.calculation_method like 'fixed_per%')                            as othervar_raw
  from dt d
),
q as (
  select u.*,
    -- applicabilità per famiglia (contesto dell'ordine)
    (not u.is_cancelled and u.is_shipped)                as app_shipping,
    (u.channel = 'card')                                 as app_fee_payment,
    (u.channel = 'cod' and u.is_delivered)               as app_fee_cod,
    u.had_giacenza                                       as app_giacenza,
    (not u.is_cancelled and u.is_shipped)                as app_cogs,
    (not u.is_cancelled and u.is_shipped)                as app_fulfillment,
    (not u.is_cancelled and u.is_shipped)                as app_packaging,
    (u.is_returned or u.returned_event_at is not null)   as app_reso,
    (u.had_giacenza and u.is_delivered)                  as app_riconsegna,
    (not u.is_cancelled)                                 as app_other_variable,
    -- ricavi
    case when u.is_delivered then u.gross_total else 0 end             as realized_revenue,
    case when not u.is_terminal then u.gross_total end                 as expected_revenue,
    -- costi applicati (0 se non applicabile o non configurato)
    case when not u.is_cancelled and u.is_shipped then coalesce(u.ship_raw, 0) else 0 end as shipping,
    case when u.channel = 'card'
         then u.gross_total * coalesce(u.feecard_pct_raw, 0) / 100 + coalesce(u.feecard_fix_raw, 0)
         else 0 end                                                    as fee_payment,
    case when u.channel = 'cod' and u.is_delivered then coalesce(u.feecod_raw, 0) else 0 end as fee_cod,
    case when u.had_giacenza then coalesce(u.giac_raw, 0) else 0 end   as giacenza,
    case when not u.is_cancelled and u.is_shipped
         then coalesce(u.cogs_fix_raw, 0) + coalesce(u.cogs_item_raw, 0) * u.item_count
         else 0 end                                                    as cogs,
    case when not u.is_cancelled and u.is_shipped then coalesce(u.fulfill_raw, 0) else 0 end as fulfillment,
    case when not u.is_cancelled and u.is_shipped then coalesce(u.pack_raw, 0) else 0 end    as packaging,
    case when u.is_returned or u.returned_event_at is not null then coalesce(u.reso_raw, 0) else 0 end as reso,
    case when u.had_giacenza and u.is_delivered then coalesce(u.ricons_raw, 0) else 0 end    as riconsegna,
    case when not u.is_cancelled then coalesce(u.othervar_raw, 0) else 0 end                 as other_variable,
    -- gap di configurazione (solo famiglie APPLICABILI a questo ordine)
    array_remove(array[
      case when not u.is_cancelled and u.is_shipped and u.ship_raw is null then 'shipping' end,
      case when u.channel = 'card' and u.feecard_pct_raw is null and u.feecard_fix_raw is null then 'fee_payment' end,
      case when u.channel = 'cod' and u.is_delivered and u.feecod_raw is null then 'fee_cod' end,
      case when u.had_giacenza and u.giac_raw is null then 'giacenza' end,
      case when not u.is_cancelled and u.is_shipped and u.cogs_fix_raw is null and u.cogs_item_raw is null then 'cogs' end,
      case when not u.is_cancelled and u.is_shipped and u.fulfill_raw is null then 'fulfillment' end,
      case when not u.is_cancelled and u.is_shipped and u.pack_raw is null then 'packaging' end,
      case when (u.is_returned or u.returned_event_at is not null) and u.reso_raw is null then 'reso' end,
      case when u.had_giacenza and u.is_delivered and u.ricons_raw is null then 'riconsegna' end,
      case when not u.is_cancelled and u.othervar_raw is null then 'other_variable' end
    ], null) as missing_components,
    -- basi di consegna (punto H: mai spacciare un proxy per evento reale)
    case when u.channel = 'card' and u.is_delivered then 'card_created_proxy'
         when u.channel = 'cod' and u.cod_status = 'delivered' and u.delivered_event_at is not null then 'widrop_event'
         when u.channel = 'cod' and u.cod_status = 'delivered' then 'cod_status_at'
    end as delivery_date_basis,
    (u.channel = 'card' and u.is_delivered) as is_delivery_proxy,
    (u.channel = 'cod' and u.is_shipped and u.shipped_event_at is null) as is_shipment_date_proxy
  from u
)
select
  -- identità
  q.id as order_id, q.brand, q.order_number, q.acquisition_date, q.channel,
  -- stato
  q.cod_status, q.is_terminal, q.is_delivered, q.is_cancelled, q.is_returned,
  (not q.is_terminal and q.cohort_age_days > cfg.unresolved_after_days) as is_unresolved,
  q.had_giacenza, q.cohort_age_days,
  -- valori (precisione piena; arrotondare solo in UI)
  q.gross_total as gross_order_value,
  q.realized_revenue,
  q.expected_revenue,          -- STIMA ottimistica (upper bound), mai sommarla ai reali
  q.cogs, q.shipping, q.fulfillment, q.giacenza, q.reso, q.riconsegna,
  q.fee_cod, q.fee_payment, q.packaging, q.other_variable,
  (q.cogs + q.shipping + q.fulfillment + q.giacenza + q.reso + q.riconsegna
   + q.fee_cod + q.fee_payment + q.packaging + q.other_variable) as total_non_ad_cost,
  q.realized_revenue
    - (q.cogs + q.shipping + q.fulfillment + q.giacenza + q.reso + q.riconsegna
       + q.fee_cod + q.fee_payment + q.packaging + q.other_variable) as contribution_margin_before_ads,
  -- qualità
  (array[ 'shipping','fee_payment','fee_cod','giacenza','cogs',
          'fulfillment','packaging','reso','riconsegna','other_variable' ]) as tracked_components,
  q.missing_components,
  (10 - cardinality(q.missing_components)) as configured_components_for_order,
  q.is_delivery_proxy,
  q.delivery_date_basis,
  q.is_shipment_date_proxy,
  metric_confidence(
    coalesce((select jsonb_agg(jsonb_build_object(
                'factor', 'missing_' || mc,
                'penalty', criticality_penalty(gc.criticality)))
              from unnest(q.missing_components) mc
              left join get_catalog_components(q.brand, q.acquisition_date) gc
                on gc.component_type = mc), '[]'::jsonb)
    || case when not q.is_terminal
            then jsonb_build_array(jsonb_build_object('factor','outcome_pending','penalty',15))
            else '[]'::jsonb end
    || case when q.is_delivery_proxy
            then jsonb_build_array(jsonb_build_object('factor','delivery_proxy_card','penalty',10))
            else '[]'::jsonb end
    || case when q.is_shipment_date_proxy
            then jsonb_build_array(jsonb_build_object('factor','shipment_date_proxy','penalty',5))
            else '[]'::jsonb end
  ) as confidence,
  (coalesce((select jsonb_agg(jsonb_build_object(
               'factor', 'missing_' || mc,
               'penalty', criticality_penalty(gc.criticality)))
             from unnest(q.missing_components) mc
             left join get_catalog_components(q.brand, q.acquisition_date) gc
               on gc.component_type = mc), '[]'::jsonb)
   || case when not q.is_terminal
           then jsonb_build_array(jsonb_build_object('factor','outcome_pending','penalty',15))
           else '[]'::jsonb end
   || case when q.is_delivery_proxy
           then jsonb_build_array(jsonb_build_object('factor','delivery_proxy_card','penalty',10))
           else '[]'::jsonb end
   || case when q.is_shipment_date_proxy
           then jsonb_build_array(jsonb_build_object('factor','shipment_date_proxy','penalty',5))
           else '[]'::jsonb end
  ) as confidence_factors,
  -- date economiche + basi dichiarate
  q.payment_date, q.shipment_date, q.delivery_date, q.failed_delivery_date, q.return_date,
  jsonb_strip_nulls(jsonb_build_object(
    'acquisition_date', 'real (orders.created_at, Europe/Rome)',
    'payment_date', case when q.channel = 'card' then 'real (created_at = pagamento carta)'
                         when q.payment_date is not null then 'real~ (consegna = incasso contrassegno)' end,
    'shipment_date', case when q.channel = 'card' and q.shipment_date is not null then 'PROXY (created_at, evasione assunta)'
                          when q.shipped_event_at is not null then 'real (evento WiDrop)'
                          when q.shipment_date is not null then 'real~ (cod_status_at ultima transizione)' end,
    'delivery_date', case when q.delivery_date is null then null
                          when q.is_delivery_proxy then 'PROXY (created_at, carta senza tracking)'
                          when q.delivered_event_at is not null then 'real (evento WiDrop)'
                          else 'real~ (cod_status_at)' end,
    'failed_delivery_date', case when q.failed_delivery_date is null then null
                                 when q.giacenza_event_at is not null then 'real (evento WiDrop)'
                                 else 'real~ (cod_status_at)' end,
    'return_date', case when q.return_date is null then null
                        when q.returned_event_at is not null then 'real (evento WiDrop)'
                        else 'real~ (cod_status_at)' end,
    'expected_revenue', case when q.expected_revenue is not null
                             then 'STIMA ottimistica: assume consegna (upper bound)' end
  )) as date_basis
from q
left join lateral get_cohort_config(q.brand) cfg on true;

-- ------------------------------------------------------------
-- 6. v_cpd_cohort_daily — IL CPD UFFICIALE, per data di acquisizione.
--    FULL JOIN con l'ad spend: un giorno con spesa e zero ordini è una
--    coorte vuota che ha comunque bruciato advertising (non sparisce).
--    CPD = costo coorte / consegne della coorte; NULL con zero consegne.
-- ------------------------------------------------------------
create view v_cpd_cohort_daily as
with oe as (select * from v_order_economics),
ad as (
  select brand, date as acquisition_date, sum(spend) as spend
  from ad_spend_daily group by 1, 2
),
agg as (
  select brand, acquisition_date,
    count(*)                                        as orders_acquired,
    count(*) filter (where is_delivered)            as deliveries,
    count(*) filter (where is_terminal)             as terminal_orders,
    count(*) filter (where not is_terminal)         as pending_orders,
    count(*) filter (where is_unresolved)           as unresolved_orders,
    count(*) filter (where is_delivered and is_delivery_proxy) as proxy_deliveries,
    sum(gross_order_value)                          as gross_acquired_value,
    sum(realized_revenue)                           as realized_revenue,
    sum(coalesce(expected_revenue, 0))              as pending_revenue_upper_bound,
    sum(total_non_ad_cost)                          as cohort_cost_non_ad,
    sum(cogs) as cogs, sum(shipping) as shipping, sum(giacenza) as giacenza,
    sum(reso) as reso, sum(fee_cod) as fee_cod, sum(fee_payment) as fee_payment
  from oe group by 1, 2
),
mis as (
  select brand, acquisition_date, array_agg(distinct mc) as missing_components
  from oe, unnest(missing_components) mc
  group by 1, 2
)
select
  coalesce(a.brand, ad.brand)                        as brand,
  coalesce(a.acquisition_date, ad.acquisition_date)  as acquisition_date,
  coalesce(a.orders_acquired, 0)                     as orders_acquired,
  coalesce(a.deliveries, 0)                          as deliveries,
  coalesce(a.terminal_orders, 0)                     as terminal_orders,
  coalesce(a.pending_orders, 0)                      as pending_orders,
  coalesce(a.unresolved_orders, 0)                   as unresolved_orders,
  coalesce(a.gross_acquired_value, 0)                as gross_acquired_value,
  coalesce(a.realized_revenue, 0)                    as realized_revenue,
  coalesce(a.pending_revenue_upper_bound, 0)         as pending_revenue_upper_bound,
  coalesce(ad.spend, 0)                              as advertising_cost,
  coalesce(a.cohort_cost_non_ad, 0)                  as cohort_cost_non_ad,
  coalesce(a.proxy_deliveries, 0)                    as proxy_deliveries,
  a.cogs, a.shipping, a.giacenza, a.reso, a.fee_cod, a.fee_payment,
  -- CPD ufficiali (PARZIALI finché missing_components non è vuoto)
  case when coalesce(a.deliveries,0) > 0 then coalesce(ad.spend,0)              / a.deliveries end as advertising_cpd,
  case when coalesce(a.deliveries,0) > 0 then coalesce(a.cohort_cost_non_ad,0)  / a.deliveries end as logistic_cpd,
  case when coalesce(a.deliveries,0) > 0
       then (coalesce(ad.spend,0) + coalesce(a.cohort_cost_non_ad,0)) / a.deliveries end           as total_cpd,
  coalesce(a.realized_revenue,0) - coalesce(a.cohort_cost_non_ad,0) - coalesce(ad.spend,0)
                                                     as contribution_after_ads,
  -- maturità (soglie da cohort_config, documentate lì)
  case when a.orders_acquired is null then null
       when a.terminal_orders::numeric / a.orders_acquired >= cfg.matured_terminal_rate
         or ( (current_date - coalesce(a.acquisition_date, ad.acquisition_date)) >= cfg.maturity_days
              and a.pending_orders::numeric / a.orders_acquired <= cfg.max_unresolved_rate )
         then 'matured'
       when a.terminal_orders::numeric / a.orders_acquired >= cfg.partial_terminal_rate
         then 'partially_matured'
       else 'immature' end                           as maturity,
  case when a.orders_acquired is not null
       then round(a.terminal_orders::numeric / a.orders_acquired, 4) end as terminal_rate,
  (current_date - coalesce(a.acquisition_date, ad.acquisition_date))     as cohort_age_days,
  coalesce(m.missing_components, '{}')               as missing_components,
  -- confidence: NULL per coorti vuote (nessun ordine = nessuna metrica da fidarsi)
  case when coalesce(a.orders_acquired, 0) = 0 then null else metric_confidence(
    case when a.orders_acquired is not null and a.terminal_orders < a.orders_acquired
         then jsonb_build_array(jsonb_build_object(
                'factor', 'cohort_immaturity',
                'penalty', round(40 * (1 - a.terminal_orders::numeric / a.orders_acquired))))
         else '[]'::jsonb end
    || coalesce((select jsonb_agg(jsonb_build_object(
                   'factor', 'missing_' || mc,
                   'penalty', criticality_penalty(gc.criticality)))
                 from unnest(coalesce(m.missing_components, '{}')) mc
                 left join get_catalog_components(coalesce(a.brand, ad.brand),
                              coalesce(a.acquisition_date, ad.acquisition_date)) gc
                   on gc.component_type = mc), '[]'::jsonb)
    || case when coalesce(a.proxy_deliveries, 0) > 0
            then jsonb_build_array(jsonb_build_object('factor','delivery_proxy_card','penalty',10))
            else '[]'::jsonb end
  ) end as confidence,
  ( case when a.orders_acquired is not null and a.terminal_orders < a.orders_acquired
         then jsonb_build_array(jsonb_build_object(
                'factor', 'cohort_immaturity',
                'penalty', round(40 * (1 - a.terminal_orders::numeric / a.orders_acquired))))
         else '[]'::jsonb end
    || coalesce((select jsonb_agg(jsonb_build_object(
                   'factor', 'missing_' || mc,
                   'penalty', criticality_penalty(gc.criticality)))
                 from unnest(coalesce(m.missing_components, '{}')) mc
                 left join get_catalog_components(coalesce(a.brand, ad.brand),
                              coalesce(a.acquisition_date, ad.acquisition_date)) gc
                   on gc.component_type = mc), '[]'::jsonb)
    || case when coalesce(a.proxy_deliveries, 0) > 0
            then jsonb_build_array(jsonb_build_object('factor','delivery_proxy_card','penalty',10))
            else '[]'::jsonb end
  ) as confidence_factors
from agg a
full join ad on ad.brand = a.brand and ad.acquisition_date = a.acquisition_date
left join mis m on m.brand = coalesce(a.brand, ad.brand)
              and m.acquisition_date = coalesce(a.acquisition_date, ad.acquisition_date)
left join lateral get_cohort_config(coalesce(a.brand, ad.brand)) cfg on true;

-- ------------------------------------------------------------
-- 7. Aggregati weekly/monthly: SOMME dei numeratori/denominatori della
--    daily, mai medie di CPD. Maturità/confidence ricalcolate sui totali;
--    l'età della coorte aggregata è quella dell'acquisizione PIÙ RECENTE
--    del bucket (criterio conservativo).
-- ------------------------------------------------------------
create view v_cpd_cohort_weekly as
with d as (select * from v_cpd_cohort_daily),
agg as (
  select brand, date_trunc('week', acquisition_date)::date as week,
    sum(orders_acquired) as orders_acquired, sum(deliveries) as deliveries,
    sum(terminal_orders) as terminal_orders, sum(pending_orders) as pending_orders,
    sum(unresolved_orders) as unresolved_orders,
    sum(gross_acquired_value) as gross_acquired_value,
    sum(realized_revenue) as realized_revenue,
    sum(pending_revenue_upper_bound) as pending_revenue_upper_bound,
    sum(advertising_cost) as advertising_cost,
    sum(cohort_cost_non_ad) as cohort_cost_non_ad,
    sum(proxy_deliveries) as proxy_deliveries,
    max(acquisition_date) as youngest_acquisition
  from d group by 1, 2
),
mis as (
  select brand, date_trunc('week', acquisition_date)::date as week,
    array_agg(distinct mc) as missing_components
  from d, unnest(missing_components) mc
  group by 1, 2
)
select a.brand, a.week,
  a.orders_acquired, a.deliveries, a.terminal_orders, a.pending_orders, a.unresolved_orders,
  a.gross_acquired_value, a.realized_revenue, a.pending_revenue_upper_bound,
  a.advertising_cost, a.cohort_cost_non_ad,
  case when a.deliveries > 0 then a.advertising_cost / a.deliveries end                          as advertising_cpd,
  case when a.deliveries > 0 then a.cohort_cost_non_ad / a.deliveries end                        as logistic_cpd,
  case when a.deliveries > 0 then (a.advertising_cost + a.cohort_cost_non_ad) / a.deliveries end as total_cpd,
  a.realized_revenue - a.cohort_cost_non_ad - a.advertising_cost as contribution_after_ads,
  case when a.orders_acquired = 0 then null
       when a.terminal_orders::numeric / a.orders_acquired >= cfg.matured_terminal_rate
         or ( (current_date - a.youngest_acquisition) >= cfg.maturity_days
              and a.pending_orders::numeric / a.orders_acquired <= cfg.max_unresolved_rate )
         then 'matured'
       when a.terminal_orders::numeric / a.orders_acquired >= cfg.partial_terminal_rate
         then 'partially_matured'
       else 'immature' end as maturity,
  case when a.orders_acquired > 0 then round(a.terminal_orders::numeric / a.orders_acquired, 4) end as terminal_rate,
  (current_date - a.youngest_acquisition) as cohort_age_days,
  coalesce(m.missing_components, '{}') as missing_components,
  case when a.orders_acquired = 0 then null else metric_confidence(
    case when a.terminal_orders < a.orders_acquired
         then jsonb_build_array(jsonb_build_object(
                'factor', 'cohort_immaturity',
                'penalty', round(40 * (1 - a.terminal_orders::numeric / a.orders_acquired))))
         else '[]'::jsonb end
    || coalesce((select jsonb_agg(jsonb_build_object(
                   'factor', 'missing_' || mc,
                   'penalty', criticality_penalty(gc.criticality)))
                 from unnest(coalesce(m.missing_components, '{}')) mc
                 left join get_catalog_components(a.brand, a.youngest_acquisition) gc
                   on gc.component_type = mc), '[]'::jsonb)
    || case when a.proxy_deliveries > 0
            then jsonb_build_array(jsonb_build_object('factor','delivery_proxy_card','penalty',10))
            else '[]'::jsonb end
  ) end as confidence,
  case when a.orders_acquired = 0 then null else (
    case when a.terminal_orders < a.orders_acquired
         then jsonb_build_array(jsonb_build_object(
                'factor', 'cohort_immaturity',
                'penalty', round(40 * (1 - a.terminal_orders::numeric / a.orders_acquired))))
         else '[]'::jsonb end
    || coalesce((select jsonb_agg(jsonb_build_object(
                   'factor', 'missing_' || mc,
                   'penalty', criticality_penalty(gc.criticality)))
                 from unnest(coalesce(m.missing_components, '{}')) mc
                 left join get_catalog_components(a.brand, a.youngest_acquisition) gc
                   on gc.component_type = mc), '[]'::jsonb)
    || case when a.proxy_deliveries > 0
            then jsonb_build_array(jsonb_build_object('factor','delivery_proxy_card','penalty',10))
            else '[]'::jsonb end
  ) end as confidence_factors
from agg a
left join mis m on m.brand = a.brand and m.week = a.week
left join lateral get_cohort_config(a.brand) cfg on true;

create view v_cpd_cohort_monthly as
with d as (select * from v_cpd_cohort_daily),
agg as (
  select brand, date_trunc('month', acquisition_date)::date as month,
    sum(orders_acquired) as orders_acquired, sum(deliveries) as deliveries,
    sum(terminal_orders) as terminal_orders, sum(pending_orders) as pending_orders,
    sum(unresolved_orders) as unresolved_orders,
    sum(gross_acquired_value) as gross_acquired_value,
    sum(realized_revenue) as realized_revenue,
    sum(pending_revenue_upper_bound) as pending_revenue_upper_bound,
    sum(advertising_cost) as advertising_cost,
    sum(cohort_cost_non_ad) as cohort_cost_non_ad,
    sum(proxy_deliveries) as proxy_deliveries,
    max(acquisition_date) as youngest_acquisition
  from d group by 1, 2
),
mis as (
  select brand, date_trunc('month', acquisition_date)::date as month,
    array_agg(distinct mc) as missing_components
  from d, unnest(missing_components) mc
  group by 1, 2
)
select a.brand, a.month,
  a.orders_acquired, a.deliveries, a.terminal_orders, a.pending_orders, a.unresolved_orders,
  a.gross_acquired_value, a.realized_revenue, a.pending_revenue_upper_bound,
  a.advertising_cost, a.cohort_cost_non_ad,
  case when a.deliveries > 0 then a.advertising_cost / a.deliveries end                          as advertising_cpd,
  case when a.deliveries > 0 then a.cohort_cost_non_ad / a.deliveries end                        as logistic_cpd,
  case when a.deliveries > 0 then (a.advertising_cost + a.cohort_cost_non_ad) / a.deliveries end as total_cpd,
  a.realized_revenue - a.cohort_cost_non_ad - a.advertising_cost as contribution_after_ads,
  case when a.orders_acquired = 0 then null
       when a.terminal_orders::numeric / a.orders_acquired >= cfg.matured_terminal_rate
         or ( (current_date - a.youngest_acquisition) >= cfg.maturity_days
              and a.pending_orders::numeric / a.orders_acquired <= cfg.max_unresolved_rate )
         then 'matured'
       when a.terminal_orders::numeric / a.orders_acquired >= cfg.partial_terminal_rate
         then 'partially_matured'
       else 'immature' end as maturity,
  case when a.orders_acquired > 0 then round(a.terminal_orders::numeric / a.orders_acquired, 4) end as terminal_rate,
  (current_date - a.youngest_acquisition) as cohort_age_days,
  coalesce(m.missing_components, '{}') as missing_components,
  case when a.orders_acquired = 0 then null else metric_confidence(
    case when a.terminal_orders < a.orders_acquired
         then jsonb_build_array(jsonb_build_object(
                'factor', 'cohort_immaturity',
                'penalty', round(40 * (1 - a.terminal_orders::numeric / a.orders_acquired))))
         else '[]'::jsonb end
    || coalesce((select jsonb_agg(jsonb_build_object(
                   'factor', 'missing_' || mc,
                   'penalty', criticality_penalty(gc.criticality)))
                 from unnest(coalesce(m.missing_components, '{}')) mc
                 left join get_catalog_components(a.brand, a.youngest_acquisition) gc
                   on gc.component_type = mc), '[]'::jsonb)
    || case when a.proxy_deliveries > 0
            then jsonb_build_array(jsonb_build_object('factor','delivery_proxy_card','penalty',10))
            else '[]'::jsonb end
  ) end as confidence,
  case when a.orders_acquired = 0 then null else (
    case when a.terminal_orders < a.orders_acquired
         then jsonb_build_array(jsonb_build_object(
                'factor', 'cohort_immaturity',
                'penalty', round(40 * (1 - a.terminal_orders::numeric / a.orders_acquired))))
         else '[]'::jsonb end
    || coalesce((select jsonb_agg(jsonb_build_object(
                   'factor', 'missing_' || mc,
                   'penalty', criticality_penalty(gc.criticality)))
                 from unnest(coalesce(m.missing_components, '{}')) mc
                 left join get_catalog_components(a.brand, a.youngest_acquisition) gc
                   on gc.component_type = mc), '[]'::jsonb)
    || case when a.proxy_deliveries > 0
            then jsonb_build_array(jsonb_build_object('factor','delivery_proxy_card','penalty',10))
            else '[]'::jsonb end
  ) end as confidence_factors
from agg a
left join mis m on m.brand = a.brand and m.month = a.month
left join lateral get_cohort_config(a.brand) cfg on true;

-- ------------------------------------------------------------
-- Rollback:
--   drop view if exists v_cpd_cohort_monthly;
--   drop view if exists v_cpd_cohort_weekly;
--   drop view if exists v_cpd_cohort_daily;
--   drop view if exists v_order_economics;
--   drop view if exists v_widrop_event_dates;
--   drop function if exists get_cohort_config(text);
--   drop table if exists cohort_config;
--   drop function if exists criticality_penalty(text);
-- ------------------------------------------------------------
