-- ============================================================
-- Migration 0014 — Cost Engine (modello a componenti)
--
-- SOLO STRUTTURA. Additiva e non distruttiva:
--   • crea la tabella `cost_components` (modello a componenti scalabile)
--   • crea la funzione resolver `get_cost_component(...)` con priorità
--   • crea indici
-- NON tocca cost_rules, get_cost(), v_daily_pnl né alcun oggetto esistente.
-- NON inserisce alcun dato (nessun seed di costi reali).
--
-- Le view CPD/coorti (migration successive) leggeranno da qui. La migrazione
-- dei valori già in cost_rules dentro cost_components è uno step separato e
-- approvato a parte.
-- ============================================================

create table cost_components (
  id                 bigint generated always as identity primary key,
  brand              text references brands(id),      -- null = tutti i brand
  store_id           text,                            -- futuro multi-store
  component_type     text not null,                   -- cogs|fulfillment|shipping|giacenza|reso|riconsegna|fee_cod|fee_payment|packaging|operating|other_variable
  calculation_method text not null check (calculation_method in (
    'fixed_per_order', 'fixed_per_delivery', 'fixed_per_item',
    'percentage_of_revenue', 'percentage_of_payment',
    'fixed_monthly', 'manual_actual', 'allocation'
  )),
  amount             numeric,                          -- per i metodi fixed_*/manual_actual
  percentage         numeric,                          -- per i metodi percentage_*
  applies_to         text,                             -- null/'all' | 'card' | 'cod' | stato COD (shipped/delivered/giacenza/returned)
  payment_method     text,                             -- opzionale (es. 'cod','card')
  carrier            text,                             -- opzionale
  product_id         bigint references products(id),   -- opzionale
  priority           int not null default 100,         -- minore vince
  valid_from         date not null,
  valid_to           date,                             -- null = aperto
  source             text,                             -- 'manual'|'contract'|'estimate'|'migrated'
  note               text,
  created_at         timestamptz not null default now()
);

create index cost_components_lookup_idx
  on cost_components (component_type, brand, valid_from);
create index cost_components_validity_idx
  on cost_components (valid_from, valid_to);

alter table cost_components enable row level security;

-- Resolver: restituisce la riga di costo vincente per (tipo, contesto, data).
-- Regola di priorità (una sola riga vince, niente doppio conteggio):
--   1. finestra di validità che contiene la data
--   2. priority crescente (minore vince)
--   3. specificità: brand > generico, applies_to specifico > null,
--      payment_method/product specifici > null
--   4. valid_from più recente
create or replace function get_cost_component(
  p_brand          text,
  p_type           text,
  p_date           date,
  p_applies_to     text default null,
  p_payment_method text default null,
  p_carrier        text default null,
  p_product_id     bigint default null
) returns table (
  calculation_method text,
  amount             numeric,
  percentage         numeric,
  applies_to         text,
  priority           int,
  source             text,
  valid_from         date
) language sql stable as $$
  select c.calculation_method, c.amount, c.percentage, c.applies_to,
         c.priority, c.source, c.valid_from
  from cost_components c
  where c.component_type = p_type
    and (c.brand = p_brand or c.brand is null)
    and c.valid_from <= p_date
    and (c.valid_to is null or c.valid_to >= p_date)
    and (c.applies_to is null or c.applies_to = 'all' or c.applies_to = p_applies_to)
    and (c.payment_method is null or c.payment_method = p_payment_method)
    and (c.carrier is null or c.carrier = p_carrier)
    and (c.product_id is null or c.product_id = p_product_id)
  order by
    c.priority asc,
    (c.brand is not null) desc,
    (c.applies_to is not null) desc,
    (c.payment_method is not null) desc,
    (c.product_id is not null) desc,
    c.valid_from desc
  limit 1
$$;
