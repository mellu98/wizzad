-- ============================================================
-- Migration 0004 — override manuali per giorno
--
-- Permette di forzare a mano una o più righe del P&L di un giorno
-- (es. inserire l'ad spend a mano, correggere shipping/fee/giacenze).
-- La view usa coalesce(override, calcolato): se l'override è null usa il
-- valore calcolato. Il netto viene ricalcolato dalle righe (eventualmente
-- forzate), quindi resta sempre coerente. Colonne di output invariate.
-- ============================================================

create table daily_overrides (
  brand           text references brands(id) not null,
  date            date not null,
  o_revenue       numeric,
  o_ad_spend      numeric,
  o_shipping      numeric,
  o_giacenze_cost numeric,
  o_fees          numeric,
  note            text,
  updated_at      timestamptz not null default now(),
  primary key (brand, date)
);

create or replace view v_daily_pnl as
with o as (
  select
    brand,
    created_at::date as date,
    count(*) filter (where channel='card')                         as orders_card,
    count(*) filter (where channel='cod')                          as orders_cod,
    count(*) filter (where channel='cod' and cod_status='cancelled') as cod_cancelled,
    count(*) filter (where channel='cod' and cod_status='giacenza')  as cod_giacenze,
    count(*) filter (where channel='cod' and cod_status='delivered') as cod_delivered,
    sum(gross_total) filter (where channel='card')                   as revenue_card,
    sum(gross_total) filter (where channel='cod'
                             and cod_status='delivered')             as revenue_cod,
    sum(get_cost(brand,'shipping_card',created_at::date))
        filter (where channel='card')                                as ship_card,
    sum(get_cost(brand,'shipping_cod',created_at::date))
        filter (where channel='cod' and cod_status in
                ('shipped','delivered','giacenza','returned'))       as ship_cod,
    sum(get_cost(brand,'giacenza',created_at::date))
        filter (where cod_status='giacenza')                         as cost_giacenze,
    sum(get_cost(brand,'fee_cod',created_at::date))
        filter (where channel='cod' and cod_status='delivered')      as fee_cod,
    sum(gross_total * get_cost(brand,'fee_shopify_pct',created_at::date)/100
        + get_cost(brand,'fee_shopify_fix',created_at::date))
        filter (where channel='card')                                as fee_shopify
  from orders
  group by brand, created_at::date
),
a as (
  select brand, date, sum(spend) as ad_spend
  from ad_spend_daily group by brand, date
),
m as (
  select brand, date, sum(amount) as manual
  from (
    select brand, date, amount from manual_costs
    union all
    select brand, date, amount from v_recurring_daily
  ) z
  group by brand, date
),
base as (
  select
    coalesce(o.brand, a.brand, m.brand)  as brand,
    coalesce(o.date, a.date, m.date)     as date,
    o.orders_card, o.orders_cod, o.cod_delivered, o.cod_cancelled, o.cod_giacenze,
    coalesce(o.revenue_card,0) + coalesce(o.revenue_cod,0)          as revenue_raw,
    coalesce(a.ad_spend,0)                                          as ad_raw,
    coalesce(o.ship_card,0)+coalesce(o.ship_cod,0)                  as ship_raw,
    coalesce(o.cost_giacenze,0)                                     as gia_raw,
    coalesce(o.fee_cod,0)+coalesce(o.fee_shopify,0)                 as fees_raw,
    coalesce(m.manual,0)                                            as manual_raw
  from o
  full join a using (brand, date)
  full join m using (brand, date)
)
select
  b.brand, b.date,
  b.orders_card, b.orders_cod, b.cod_delivered, b.cod_cancelled, b.cod_giacenze,
  coalesce(ov.o_revenue,       b.revenue_raw) as revenue,
  coalesce(ov.o_ad_spend,      b.ad_raw)      as ad_spend,
  coalesce(ov.o_shipping,      b.ship_raw)    as shipping,
  coalesce(ov.o_giacenze_cost, b.gia_raw)     as giacenze_cost,
  coalesce(ov.o_fees,          b.fees_raw)    as fees,
  b.manual_raw                                as manual_costs,
  coalesce(ov.o_revenue,       b.revenue_raw)
    - coalesce(ov.o_ad_spend,      b.ad_raw)
    - coalesce(ov.o_shipping,      b.ship_raw)
    - coalesce(ov.o_giacenze_cost, b.gia_raw)
    - coalesce(ov.o_fees,          b.fees_raw)
    - b.manual_raw                            as net_profit
from base b
left join daily_overrides ov using (brand, date);
