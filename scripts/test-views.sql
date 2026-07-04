-- ============================================================
-- test-views.sql — verifica manuale di v_daily_pnl e v_monthly_pnl
--
-- Usa un brand fittizio '_test' con cost_rules note, così il test è
-- indipendente dai costi reali di ONYX (che possono cambiare nel tempo).
-- Ordine di esecuzione: SETUP → QUERY (confronta con i valori attesi
-- nei commenti) → CLEANUP.
--
-- NB: get_cost() legge la colonna `amount` anche per fee_shopify_pct
-- (la view fa amount/100), quindi la percentuale va messa in `amount`.
-- ============================================================

-- ==================== SETUP ====================

insert into brands (id, name) values ('_test', 'Brand di test');

insert into cost_rules (brand, cost_type, amount, valid_from, note) values
  ('_test', 'shipping_card',   6.10, '2026-01-01', 'test'),
  ('_test', 'shipping_cod',    8.50, '2026-01-01', 'test'),
  ('_test', 'fee_cod',         1.00, '2026-01-01', 'test'),
  ('_test', 'fee_shopify_pct', 2.9,  '2026-01-01', 'test: 2,9%'),
  ('_test', 'fee_shopify_fix', 0.30, '2026-01-01', 'test'),
  ('_test', 'giacenza',        5.00, '2026-01-01', 'test');

-- 6 ordini: mix carta/COD, con una giacenza e un annullato
insert into orders (brand, shopify_id, order_number, created_at, channel, gross_total, items, cod_status, cod_status_at) values
  -- 2026-06-01
  ('_test', 'test-1', '#T1001', '2026-06-01 10:00:00+02', 'card', 44.90, '[{"sku":"ONYX-1","qty":1,"price":44.90}]', null, null),
  ('_test', 'test-2', '#T1002', '2026-06-01 12:00:00+02', 'cod',  44.90, '[{"sku":"ONYX-1","qty":1,"price":44.90}]', 'delivered', '2026-06-05 12:00:00+02'),
  ('_test', 'test-3', '#T1003', '2026-06-01 15:00:00+02', 'cod',  44.90, '[{"sku":"ONYX-1","qty":1,"price":44.90}]', 'giacenza',  '2026-06-08 12:00:00+02'),
  -- 2026-06-02
  ('_test', 'test-4', '#T1004', '2026-06-02 09:00:00+02', 'cod',  44.90, '[{"sku":"ONYX-1","qty":1,"price":44.90}]', 'cancelled', '2026-06-02 18:00:00+02'),
  ('_test', 'test-5', '#T1005', '2026-06-02 11:00:00+02', 'cod',  89.80, '[{"sku":"ONYX-1","qty":2,"price":44.90}]', 'delivered', '2026-06-06 12:00:00+02'),
  ('_test', 'test-6', '#T1006', '2026-06-02 16:00:00+02', 'card', 89.80, '[{"sku":"ONYX-1","qty":2,"price":44.90}]', null, null);

-- spesa ads su 3 giorni (il 3° giorno non ha ordini: la FULL JOIN deve tenerlo)
insert into ad_spend_daily (brand, date, account_id, campaign_id, spend) values
  ('_test', '2026-06-01', 'act_test', '_all', 50.00),
  ('_test', '2026-06-02', 'act_test', '_all', 30.00),
  ('_test', '2026-06-03', 'act_test', '_all', 20.00);

-- un costo manuale
insert into manual_costs (brand, date, category, amount, note) values
  ('_test', '2026-06-02', 'tool', 10.00, 'abbonamento di test');

-- ==================== QUERY ====================

-- ---------- v_daily_pnl: valori attesi (calcolati a mano) ----------
--
-- 2026-06-01:
--   orders_card=1, orders_cod=2, cod_delivered=1, cod_cancelled=0, cod_giacenze=1
--   revenue       = 44.90 (carta) + 44.90 (COD consegnato) = 89.80
--                   (la giacenza NON genera revenue)
--   ad_spend      = 50.00
--   shipping      = 6.10 (1 carta) + 8.50*2 (COD delivered + giacenza) = 23.10
--   giacenze_cost = 5.00
--   fees          = 1.00 (fee_cod sul consegnato)
--                 + 44.90*2.9/100 + 0.30 = 1.6021 (shopify su carta)  → 2.6021
--   manual_costs  = 0
--   net_profit    = 89.80 - 50 - 23.10 - 5.00 - 2.6021 - 0 = 9.0979
--
-- 2026-06-02:
--   orders_card=1, orders_cod=2, cod_delivered=1, cod_cancelled=1, cod_giacenze=0
--   revenue       = 89.80 (carta) + 89.80 (COD consegnato) = 179.60
--                   (l'annullato non genera revenue né shipping)
--   ad_spend      = 30.00
--   shipping      = 6.10 (carta) + 8.50 (solo il COD consegnato) = 14.60
--   giacenze_cost = 0
--   fees          = 1.00 + (89.80*2.9/100 + 0.30 = 2.9042) = 3.9042
--   manual_costs  = 10.00
--   net_profit    = 179.60 - 30 - 14.60 - 0 - 3.9042 - 10 = 121.0958
--
-- 2026-06-03 (solo spesa ads, nessun ordine):
--   revenue=0, ad_spend=20.00, shipping=0, fees=0, net_profit = -20.00
--   (i contatori ordini sono NULL: nessuna riga ordini quel giorno)

select * from v_daily_pnl
where brand = '_test'
order by date;

-- ---------- v_monthly_pnl: valori attesi (giugno 2026) ----------
--
--   revenue       = 89.80 + 179.60          = 269.40
--   ad_spend      = 50 + 30 + 20            = 100.00
--   shipping      = 23.10 + 14.60           = 37.70
--   giacenze_cost = 5.00
--   fees          = 2.6021 + 3.9042         = 6.5063
--   manual_costs  = 10.00
--   net_profit    = 9.0979 + 121.0958 - 20  = 110.1937

select * from v_monthly_pnl
where brand = '_test'
order by month;

-- ==================== CLEANUP ====================
-- Rimuove tutti i dati di test (eseguire dopo aver verificato i numeri).

delete from manual_costs   where brand = '_test';
delete from ad_spend_daily where brand = '_test';
delete from orders         where brand = '_test';
delete from cost_rules     where brand = '_test';
delete from brands         where id = '_test';
