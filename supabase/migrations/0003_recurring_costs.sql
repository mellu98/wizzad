-- ============================================================
-- Migration 0003 — costi fissi ricorrenti (abbonamenti) + aggancio al P&L
--
-- I costi fissi mensili (Shopify, Loox, ElevenLabs, Claude, ...) vivono in
-- recurring_costs con un giorno di addebito e una validità temporale.
-- Una view li espande al giorno giusto di ogni mese e li unisce ai
-- manual_costs dentro v_daily_pnl. Nessuna tabella esistente viene toccata.
-- ============================================================

create table recurring_costs (
  id          bigserial primary key,
  brand       text references brands(id),      -- null = costo generale (tutti i brand)
  name        text not null,                   -- 'Abbonamento Shopify', 'Loox'...
  category    text not null default 'subscription',
  amount      numeric not null,
  billing_day int not null check (billing_day between 1 and 31), -- giorno di addebito
  active_from date not null,
  active_to   date,                            -- null = ancora attivo
  note        text
);

-- Espande ogni costo ricorrente al suo giorno di addebito per ogni mese
-- attivo. Se billing_day supera i giorni del mese, usa l'ultimo giorno.
create or replace view v_recurring_daily as
with expanded as (
  select
    r.brand,
    r.amount,
    r.active_from,
    r.active_to,
    (mm
      + (least(
           r.billing_day,
           extract(day from (mm + interval '1 month - 1 day'))::int
         ) - 1) * interval '1 day'
    )::date as bill_date
  from recurring_costs r
  cross join lateral generate_series(
    date_trunc('month', r.active_from),
    date_trunc('month', coalesce(r.active_to, current_date)),
    interval '1 month'
  ) as mm
)
select brand, bill_date as date, amount
from expanded
where bill_date >= active_from
  and bill_date <= coalesce(active_to, current_date);

-- Ricrea v_daily_pnl includendo i costi ricorrenti nei "manual_costs".
-- Colonne di output invariate → v_monthly_pnl resta valida.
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
)
select
  coalesce(o.brand, a.brand, m.brand)  as brand,
  coalesce(o.date, a.date, m.date)     as date,
  o.orders_card, o.orders_cod, o.cod_delivered, o.cod_cancelled, o.cod_giacenze,
  coalesce(o.revenue_card,0) + coalesce(o.revenue_cod,0)          as revenue,
  coalesce(a.ad_spend,0)                                          as ad_spend,
  coalesce(o.ship_card,0)+coalesce(o.ship_cod,0)                  as shipping,
  coalesce(o.cost_giacenze,0)                                     as giacenze_cost,
  coalesce(o.fee_cod,0)+coalesce(o.fee_shopify,0)                 as fees,
  coalesce(m.manual,0)                                            as manual_costs,
  coalesce(o.revenue_card,0)+coalesce(o.revenue_cod,0)
    - coalesce(a.ad_spend,0)
    - coalesce(o.ship_card,0)-coalesce(o.ship_cod,0)
    - coalesce(o.cost_giacenze,0)
    - coalesce(o.fee_cod,0)-coalesce(o.fee_shopify,0)
    - coalesce(m.manual,0)                                        as net_profit
from o
full join a using (brand, date)
full join m using (brand, date);
