-- ============================================================
-- Migration 0001 — schema iniziale Jarvis (vedi JARVIS_BLUEPRINT.md, sezione 3)
-- ============================================================

-- ============ ANAGRAFICHE ============

create table brands (
  id          text primary key,          -- 'onyx', 'quetum', 'remify'...
  name        text not null,
  shopify_domain text,
  meta_account_id text
);

create table products (
  id          bigserial primary key,
  brand       text references brands(id),
  sku         text not null,
  name        text,
  unique (brand, sku)
);

-- COGS con validità temporale: se WiDrop cambia prezzo, inserisci nuova riga
create table product_costs (
  id          bigserial primary key,
  product_id  bigint references products(id),
  cogs        numeric not null,          -- costo prodotto unitario
  valid_from  date not null,
  unique (product_id, valid_from)
);

-- ============ IL CUORE: REGOLE DI COSTO ============
-- Tutti i costi parametrici vivono qui. Modificabili a piacimento via SQL.

create table cost_rules (
  id          bigserial primary key,
  brand       text references brands(id),   -- null = vale per tutti i brand
  cost_type   text not null,                -- vedi elenco sotto
  amount      numeric,                      -- valore fisso in €
  percent     numeric,                      -- oppure % (es. fee shopify)
  valid_from  date not null,
  note        text
);

-- cost_type previsti (estendibili liberamente):
--   'shipping_cod'      spedizione ordine COD
--   'shipping_card'     spedizione ordine carta
--   'fee_cod'           fee CodFacile per ordine
--   'fee_shopify_pct'   fee Shopify % su transato carta
--   'fee_shopify_fix'   fee Shopify fissa per transazione
--   'giacenza'          costo giacenza per ordine non consegnato
--   'reso'              costo gestione reso
--   'cancellazione'     eventuale costo su annullato

-- ============ DATI GREZZI ============

create table orders (
  id            bigserial primary key,
  brand         text references brands(id) not null,
  shopify_id    text unique not null,      -- chiave di idempotenza
  order_number  text,
  created_at    timestamptz not null,
  channel       text not null check (channel in ('card','cod')),
  gross_total   numeric not null,          -- incasso lordo
  items         jsonb,                     -- [{sku, qty, price}]
  -- ciclo di vita COD (aggiornato da CodFacile/WiDrop):
  cod_status    text check (cod_status in
                  ('pending','shipped','delivered','cancelled','giacenza','returned')),
  cod_status_at timestamptz,
  updated_at    timestamptz default now()
);
create index on orders (brand, created_at);
create index on orders (cod_status);

create table ad_spend_daily (
  id          bigserial primary key,
  brand       text references brands(id) not null,
  date        date not null,
  account_id  text not null,
  campaign_id text default '_all',
  spend       numeric not null,
  unique (brand, date, account_id, campaign_id)  -- chiave di idempotenza
);

-- costi una tantum o ricorrenti manuali: tool, creativi, abbonamenti, UGC...
create table manual_costs (
  id          bigserial primary key,
  brand       text references brands(id),   -- null = costo generale
  date        date not null,
  category    text not null,                -- 'tool','creative','subscription'...
  amount      numeric not null,
  note        text
);

-- ============ FUNZIONE DI LOOKUP COSTI (usata dalle view) ============

-- restituisce la regola di costo valida per brand+tipo a una certa data
create or replace function get_cost(p_brand text, p_type text, p_date date)
returns numeric language sql stable as $$
  select coalesce(amount, 0)
  from cost_rules
  where cost_type = p_type
    and (brand = p_brand or brand is null)
    and valid_from <= p_date
  order by (brand is not null) desc, valid_from desc
  limit 1
$$;

-- ============ VIEW P&L GIORNALIERO ============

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
    -- incasso reale: carta sempre, COD solo se consegnato
    sum(gross_total) filter (where channel='card')                   as revenue_card,
    sum(gross_total) filter (where channel='cod'
                             and cod_status='delivered')             as revenue_cod,
    -- costi parametrici da cost_rules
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
  from manual_costs group by brand, date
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

-- ============ VIEW P&L MENSILE ============
-- View mensile: banale aggregazione della giornaliera

create or replace view v_monthly_pnl as
select brand, date_trunc('month', date)::date as month,
       sum(revenue) as revenue, sum(ad_spend) as ad_spend,
       sum(shipping) as shipping, sum(giacenze_cost) as giacenze_cost,
       sum(fees) as fees, sum(manual_costs) as manual_costs,
       sum(net_profit) as net_profit
from v_daily_pnl group by 1, 2;
