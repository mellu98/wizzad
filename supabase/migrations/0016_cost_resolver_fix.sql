-- ============================================================
-- Migration 0016 — Resolver multi-base esplicito (applies_to text[])
--
-- Contesto: TEST A su 0015 ha mostrato che il resolver 0014 (applies_to text
-- singolo) non ritorna insieme due componenti additive con basi diverse
-- (fee carta 1,9% 'payment' + 0,25 € 'order'). La soluzione "NULL = tutto"
-- è rifiutata perché rischia doppio conteggio tra eventi diversi.
--
-- CORREZIONE (funzione CANONICA):
--   p_applies_to diventa text[]. Il chiamante DEVE dichiarare esplicitamente
--   le basi richieste. Semantica:
--     • array valorizzato -> righe con applies_to ∈ array OPPURE 'all';
--     • NULL o array vuoto -> ZERO righe (nessun filtro implicito "tutto");
--   La riga con applies_to='all' che soddisfa più elementi dell'array è
--   restituita UNA sola volta (il WHERE filtra righe, non fa join sull'array;
--   id garantisce determinismo).
--   exclusive: dopo TUTTI i filtri (brand, validità, payment, carrier,
--   country, product, applies_to), vince UNA sola regola per rule_group per
--   priority (numero minore = precedenza maggiore) → specificità → valid_from
--   → id (tiebreak deterministico finale).
--
-- CONVENZIONE PRIORITY (valida qui, in docs/metrics-spec.md e nelle future UI):
--   • un valore numerico PIÙ BASSO = priorità MAGGIORE (priority 10 vince su 100);
--   • ordine deterministico di scelta per le regole exclusive dello stesso
--     rule_group:
--       1. priority ASC   (minore vince)
--       2. specificità DESC (regola specifica > 'all'; payment/product/... valorizzati)
--       3. valid_from DESC (versione più recente)
--       4. id DESC        (tiebreak finale stabile)
--
-- Firma:
--   PRIMA (0014): get_applicable_cost_components(
--     p_brand text, p_type text, p_date date, p_applies_to text, ...)
--   DOPO  (0016): get_applicable_cost_components(
--     p_brand text, p_component_type text, p_date date,
--     p_applies_to text[], ...)  + colonna id in output.
--
-- Compatibilità: cambia il tipo di p_applies_to (text -> text[]) e la RETURNS
-- TABLE (aggiunge id): è una firma diversa. La 0014 non ha chiamanti in
-- codice (solo query di test). Perciò 0016 fa DROP della versione text e
-- CREATE della versione text[] canonica. Nessun dato toccato, cost_components
-- invariata, cost_rules/get_cost()/v_daily_pnl invariati.
-- ============================================================

-- rimuove la versione single-base (nessun chiamante in codice)
drop function if exists get_applicable_cost_components(
  text, text, date, text, text, text, text, bigint
);

create function get_applicable_cost_components(
  p_brand          text,
  p_component_type text,
  p_date           date,
  p_applies_to     text[] default null,
  p_payment_method text default null,
  p_carrier        text default null,
  p_country        text default null,
  p_product_id     bigint default null
) returns table (
  id                 bigint,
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
    where c.component_type = p_component_type
      and (c.brand = p_brand or c.brand is null)
      and c.valid_from <= p_date
      and (c.valid_to is null or c.valid_to >= p_date)
      -- applies_to ESPLICITO: nessun filtro implicito "tutto".
      -- NULL / array vuoto -> nessuna riga.
      and p_applies_to is not null
      and cardinality(p_applies_to) > 0
      and (c.applies_to = 'all' or c.applies_to = any(p_applies_to))
      and (c.payment_method is null or c.payment_method = p_payment_method)
      and (c.carrier is null or c.carrier = p_carrier)
      and (c.country is null or c.country = p_country)
      and (c.product_id is null or c.product_id = p_product_id)
  ),
  additive as (
    select id, component_subtype, calculation_method, amount, percentage,
           applies_to, stacking_mode, rule_group, priority, source
    from matching
    where stacking_mode = 'additive'
  ),
  exclusive_ranked as (
    select m.*,
      row_number() over (
        partition by m.rule_group
        order by
          m.priority asc,                                   -- minore vince
          (coalesce(m.applies_to,'all') <> 'all') desc,      -- specifico > 'all'
          (m.payment_method is not null) desc,
          (m.product_id is not null) desc,
          (m.country is not null) desc,
          (m.carrier is not null) desc,
          m.valid_from desc,
          m.id desc                                          -- tiebreak deterministico
      ) as rn
    from matching m
    where m.stacking_mode = 'exclusive'
  )
  select id, component_subtype, calculation_method, amount, percentage,
         applies_to, stacking_mode, rule_group, priority, source
  from additive
  union all
  select id, component_subtype, calculation_method, amount, percentage,
         applies_to, stacking_mode, rule_group, priority, source
  from exclusive_ranked
  where rn = 1
$$;

-- ------------------------------------------------------------
-- Rollback: ripristina la versione single-base 0014.
--   drop function if exists get_applicable_cost_components(
--     text, text, date, text[], text, text, text, bigint);
--   create function get_applicable_cost_components(
--     p_brand text, p_type text, p_date date, p_applies_to text default null,
--     p_payment_method text default null, p_carrier text default null,
--     p_country text default null, p_product_id bigint default null)
--   returns table (component_subtype text, calculation_method text,
--     amount numeric, percentage numeric, applies_to text, stacking_mode text,
--     rule_group text, priority int, source text) language sql stable as $$ ... $$;
--   (corpo identico a 0014, filtro applies_to a base singola)
-- ------------------------------------------------------------
