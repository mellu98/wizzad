-- ============================================================
-- Migration 0014 — Cost Engine (modello a componenti, additive/exclusive)
--
-- SOLO STRUTTURA. Additiva e non distruttiva:
--   • crea la tabella `cost_components` (modello a componenti scalabile)
--   • crea la funzione `get_applicable_cost_components(...)` che ritorna
--     TUTTE le regole applicabili: additive sommabili + una sola vincente
--     per ogni rule_group exclusive.
--   • crea indici
-- NON tocca cost_rules, get_cost(), v_daily_pnl né alcun oggetto esistente.
-- NON inserisce alcun dato (il mirror dei costi è una migration separata).
--
-- Distinzione chiave:
--   stacking_mode = 'exclusive' → nel rule_group vince UNA sola regola
--                                 (per specificità/priorità);
--   stacking_mode = 'additive'  → tutte le regole si SOMMANO
--                                 (es. fee carta 1,9% + 0,25 €).
-- Così fulfillment e shipping (o base + supplemento) non vengono mai
-- eliminati automaticamente: si sommano se configurati come additive.
-- ============================================================

create table cost_components (
  id                 bigint generated always as identity primary key,
  brand              text references brands(id),       -- null = tutti i brand
  store_id           text,                             -- opzionale (multi-store)
  component_type     text not null check (component_type in (
    'cogs', 'fulfillment', 'shipping', 'giacenza', 'reso', 'riconsegna',
    'fee_cod', 'fee_payment', 'packaging', 'operating', 'other_variable'
  )),
  component_subtype  text,                             -- es. 'percentage'|'fixed'|'base'|'supplement'
  calculation_method text not null check (calculation_method in (
    'fixed_per_order', 'fixed_per_shipment', 'fixed_per_delivery',
    'fixed_per_failed_delivery', 'fixed_per_item',
    'percentage_of_revenue', 'percentage_of_payment',
    'fixed_monthly', 'manual_actual', 'allocation'
  )),
  amount             numeric,                          -- metodi fixed_*/manual_actual/allocation
  percentage         numeric,                          -- metodi percentage_*
  -- evento/base a cui il costo si applica (coerente con calculation_method).
  -- Il canale (card/cod) è gestito da payment_method, non qui.
  applies_to         text check (applies_to is null or applies_to in (
    'all', 'order', 'shipment', 'delivery', 'failed_delivery', 'item',
    'payment', 'revenue', 'return', 'riconsegna', 'monthly'
  )),
  payment_method     text,                             -- opzionale (es. 'cod'|'card')
  carrier            text,                             -- opzionale
  country            text,                             -- opzionale
  product_id         bigint references products(id),   -- opzionale
  rule_group         text not null,                    -- raggruppa le regole correlate
  stacking_mode      text not null default 'exclusive'
                       check (stacking_mode in ('exclusive', 'additive')),
  priority           int not null default 100,         -- minore vince (solo tra exclusive)
  valid_from         date not null,
  valid_to           date,                             -- null = aperto
  source             text check (source is null or source in (
    'manual', 'contract', 'estimate', 'migrated'
  )),
  note               text,
  created_at         timestamptz not null default now(),

  -- il metodo determina quale valore è obbligatorio
  constraint cost_components_value_ck check (
    (calculation_method in ('percentage_of_revenue', 'percentage_of_payment')
      and percentage is not null)
    or
    (calculation_method not in ('percentage_of_revenue', 'percentage_of_payment')
      and amount is not null)
  ),
  -- niente valori negativi (crediti/rimborsi non ancora supportati)
  constraint cost_components_amount_ck     check (amount is null or amount >= 0),
  constraint cost_components_percentage_ck check (percentage is null or percentage >= 0),
  -- finestra di validità coerente
  constraint cost_components_validity_ck   check (valid_to is null or valid_to >= valid_from)
);

create index cost_components_lookup_idx
  on cost_components (component_type, brand, valid_from);
create index cost_components_group_idx
  on cost_components (rule_group);
create index cost_components_validity_idx
  on cost_components (valid_from, valid_to);

alter table cost_components enable row level security;

-- Ritorna TUTTE le regole di costo applicabili per (tipo, contesto, data):
--   • le regole 'additive' vengono tutte restituite (si sommeranno);
--   • per ogni rule_group 'exclusive' ne viene restituita UNA sola, scelta
--     per priorità e specificità (brand/applies_to/payment/product/country).
-- Il chiamante (view CPD) applica poi calculation_method alla base corretta.
create or replace function get_applicable_cost_components(
  p_brand          text,
  p_type           text,
  p_date           date,
  p_applies_to     text default null,
  p_payment_method text default null,
  p_carrier        text default null,
  p_country        text default null,
  p_product_id     bigint default null
) returns table (
  component_subtype  text,
  calculation_method text,
  amount             numeric,
  percentage         numeric,
  applies_to         text,
  stacking_mode      text,
  rule_group         text,
  priority           int,
  source             text
) language sql stable as $$
  with matching as (
    select c.*
    from cost_components c
    where c.component_type = p_type
      and (c.brand = p_brand or c.brand is null)
      and c.valid_from <= p_date
      and (c.valid_to is null or c.valid_to >= p_date)
      and (c.applies_to is null or c.applies_to = 'all' or c.applies_to = p_applies_to)
      and (c.payment_method is null or c.payment_method = p_payment_method)
      and (c.carrier is null or c.carrier = p_carrier)
      and (c.country is null or c.country = p_country)
      and (c.product_id is null or c.product_id = p_product_id)
  ),
  additive as (
    select component_subtype, calculation_method, amount, percentage,
           applies_to, stacking_mode, rule_group, priority, source
    from matching
    where stacking_mode = 'additive'
  ),
  exclusive_ranked as (
    select m.*,
      row_number() over (
        partition by m.rule_group
        order by
          m.priority asc,
          (m.brand is not null) desc,
          (m.applies_to is not null) desc,
          (m.payment_method is not null) desc,
          (m.product_id is not null) desc,
          (m.country is not null) desc,
          (m.carrier is not null) desc,
          m.valid_from desc
      ) as rn
    from matching m
    where m.stacking_mode = 'exclusive'
  )
  select component_subtype, calculation_method, amount, percentage,
         applies_to, stacking_mode, rule_group, priority, source
  from additive
  union all
  select component_subtype, calculation_method, amount, percentage,
         applies_to, stacking_mode, rule_group, priority, source
  from exclusive_ranked
  where rn = 1
$$;
