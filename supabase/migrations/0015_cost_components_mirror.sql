-- ============================================================
-- Migration 0015 — Mirror cost_rules → cost_components
--
-- Copia SOLO i valori già presenti e validati in cost_rules dentro il nuovo
-- cost engine. NON tocca né cancella cost_rules.
--
-- Proprietà:
--   • idempotente  — NOT EXISTS su chiave logica (brand, component_type,
--     component_subtype, calculation_method, payment_method, rule_group,
--     valid_from, source); ri-eseguibile senza duplicati.
--   • non distruttiva — solo INSERT su cost_components.
--   • tracciabile — source='migrated', note col cost_type originale.
--   • reversibile — rollback: delete where source='migrated'.
--   • storico completo — copia TUTTE le versioni (valid_from) di ogni tipo,
--     non solo l'ultima.
--
-- NON migra: 'cancellazione' (0 €). NON inserisce packaging/reso/riconsegna/
-- COGS/operating → restano missing_components dichiarati.
--
-- Percentuali: fee_shopify_pct è salvato in cost_rules.amount (=1.9); qui va
-- in cost_components.percentage, con amount NULL, SENZA dividere per 100.
-- La divisione /100 avviene solo all'applicazione sul valore del pagamento.
-- ============================================================

insert into cost_components
  (brand, component_type, component_subtype, calculation_method, amount, percentage,
   applies_to, payment_method, rule_group, stacking_mode, priority, valid_from, source, note)
select
  cr.brand,
  m.component_type,
  m.component_subtype,
  m.calculation_method,
  case when m.value_target = 'amount'     then cr.amount end as amount,
  case when m.value_target = 'percentage' then cr.amount end as percentage,
  m.applies_to,
  m.payment_method,
  m.rule_group,
  m.stacking_mode,
  m.priority,
  cr.valid_from,
  'migrated',
  'mirror da cost_rules.' || cr.cost_type || coalesce(' — ' || cr.note, '')
from cost_rules cr
join (values
  -- cost_type,        component_type, component_subtype,    method,                      applies_to,        payment, stacking,    rule_group,             prio, value_target
  ('shipping_cod',     'shipping',     'base_cod',           'fixed_per_shipment',        'shipment',        'cod',   'exclusive', 'shipping_base',        100,  'amount'),
  ('shipping_card',    'shipping',     'base_card',          'fixed_per_shipment',        'shipment',        'card',  'exclusive', 'shipping_base',        100,  'amount'),
  ('fee_cod',          'fee_cod',      'cod_delivery_fee',   'fixed_per_delivery',        'delivery',        'cod',   'additive',  'cod_fees',             100,  'amount'),
  ('fee_shopify_pct',  'fee_payment',  'shopify_percentage', 'percentage_of_payment',     'payment',         'card',  'additive',  'card_payment_fees',    100,  'percentage'),
  ('fee_shopify_fix',  'fee_payment',  'shopify_fixed',      'fixed_per_order',           'order',           'card',  'additive',  'card_payment_fees',    100,  'amount'),
  ('giacenza',         'giacenza',     'cod_storage',        'fixed_per_failed_delivery', 'failed_delivery', 'cod',   'additive',  'failed_delivery_costs',100,  'amount')
) as m(cost_type, component_type, component_subtype, calculation_method,
       applies_to, payment_method, stacking_mode, rule_group, priority, value_target)
  on m.cost_type = cr.cost_type
where not exists (
  select 1 from cost_components x
  where x.source = 'migrated'
    and x.brand is not distinct from cr.brand
    and x.component_type = m.component_type
    and x.component_subtype = m.component_subtype
    and x.calculation_method = m.calculation_method
    and x.payment_method is not distinct from m.payment_method
    and x.rule_group = m.rule_group
    and x.valid_from = cr.valid_from
);
