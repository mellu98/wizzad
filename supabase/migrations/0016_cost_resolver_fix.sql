-- ============================================================
-- Migration 0016 — Fix resolver: applies_to permissivo quando NULL
--
-- BUG emerso nei test 0015 (TEST A): due componenti additive dello stesso
-- gruppo (fee carta 1,9% con applies_to='payment' + 0,25 € con
-- applies_to='order') non venivano MAI restituiti insieme, perché il filtro
-- applies_to del resolver 0014 escludeva la riga con base diversa:
--   applies_to=NULL  -> 0 righe (entrambe escluse)
--   applies_to='payment' -> solo la %  ; applies_to='order' -> solo la fissa
--
-- CORREZIONE (contratto della funzione):
--   • p_applies_to = NULL  -> NON filtra per applies_to: ritorna TUTTI i
--     componenti del tipo (le view CPD li sommano applicando ciascuno per il
--     proprio calculation_method). È la modalità d'uso normale.
--   • p_applies_to valorizzato -> filtra a quella base (o alle regole
--     generiche applies_to IS NULL / 'all').
--
-- Additiva e reversibile: CREATE OR REPLACE della sola funzione, stessa firma.
-- Non tocca la tabella, i dati, cost_rules, get_cost(), v_daily_pnl.
-- Rollback: ri-CREATE OR REPLACE con la versione 0014 (in fondo, commentata).
-- ============================================================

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
      -- applies_to: se il chiamante non lo specifica (NULL) NON filtra;
      -- così i componenti additive con basi diverse si ottengono tutti.
      and (p_applies_to is null
           or c.applies_to is null
           or c.applies_to = 'all'
           or c.applies_to = p_applies_to)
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

-- Rollback (versione 0014): sostituire il blocco WHERE applies_to con
--   and (c.applies_to is null or c.applies_to = 'all' or c.applies_to = p_applies_to)
-- e ri-eseguire il CREATE OR REPLACE.
