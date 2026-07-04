-- ============================================================
-- seed.sql — anagrafica brand ONYX + regole di costo iniziali
--
-- Valori confermati dall'utente il 2026-07-04 (fonte: foglio maggio + pannelli).
-- valid_from = 2026-05-01 così il backfill da inizio maggio usa i costi giusti.
--
-- Idempotente: si può rilanciare senza creare duplicati.
--
-- NB: get_cost() legge SOLO la colonna `amount` (la view fa amount/100 per
-- fee_shopify_pct), quindi anche le percentuali vanno nella colonna amount.
-- ============================================================

insert into brands (id, name, shopify_domain)
values ('onyx', 'ONYX Anti-Snore', 'onyxsleepwell.com')
on conflict (id) do update
  set name = excluded.name,
      shopify_domain = excluded.shopify_domain;

insert into cost_rules (brand, cost_type, amount, valid_from, note)
select v.brand, v.cost_type, v.amount, v.valid_from, v.note
from (values
  ('onyx', 'shipping_cod',    8.50,  '2026-05-01'::date, 'spedizione base 6,10 + supplemento contrassegno 2,40'),
  ('onyx', 'shipping_card',   6.10,  '2026-05-01'::date, 'spedizione base'),
  ('onyx', 'fee_cod',         0.50,  '2026-05-01'::date, 'fee CodFacile per ordine COD consegnato'),
  ('onyx', 'fee_shopify_pct', 1.9,   '2026-05-01'::date, 'fee Shopify online: 1,9% del transato carta (in amount: la view divide per 100)'),
  ('onyx', 'fee_shopify_fix', 0.25,  '2026-05-01'::date, 'fee Shopify online: quota fissa per transazione'),
  ('onyx', 'giacenza',        12.95, '2026-05-01'::date, 'costo per ordine COD in giacenza (il reso viene bruciato)'),
  ('onyx', 'cancellazione',   0,     '2026-05-01'::date, 'nessun costo su ordine annullato')
) as v(brand, cost_type, amount, valid_from, note)
where not exists (
  select 1 from cost_rules c
  where c.brand = v.brand
    and c.cost_type = v.cost_type
    and c.valid_from = v.valid_from
);
