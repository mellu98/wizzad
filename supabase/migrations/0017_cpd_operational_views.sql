-- ============================================================
-- Migration 0017 — Operational CPD (fotografia del periodo)
--
-- ⚠ Operational CPD = FOTOGRAFIA operativa del periodo, NON metrica di
--   redditività advertising. Numeratore e denominatore possono appartenere a
--   coorti d'acquisizione diverse (lag logistico). La redditività advertising
--   si valuta con le Acquisition Cohort views (0018).
--
--   Operational CPD = costi sostenuti nel periodo / consegne del periodo
--
-- DATE ECONOMICHE (non si usa created_at per tutti i costi):
--   advertising   -> ad_spend_daily.date            [REALE]
--   fee_payment   -> orders.created_at (ordine/pagamento carta)   [REALE~]
--   fee_cod       -> orders.cod_status_at (consegna)              [REALE~]
--   ricavi COD    -> orders.cod_status_at (consegna)              [REALE~]
--   giacenza      -> orders.cod_status_at (evento giacenza)       [REALE~]
--   manual        -> manual_costs.date (competenza)               [REALE]
--   shipping      -> data spedizione NON disponibile nello schema:
--                    fallback COD = cod_status_at ; carta = created_at [PROXY]
--   (cogs/packaging/reso/riconsegna/operating: NON configurati -> missing)
--
-- Unit cost risolti PER GIORNO dal resolver 0016 (temporalmente corretti,
-- applies_to sempre esplicito). Nessun costo assunto: se un componente manca,
-- entra 0 ed è elencato in missing_components; data_quality dichiara i proxy.
--
-- Additiva: crea solo 2 view. NON tocca v_daily_pnl/v_monthly_pnl.
-- Rollback: drop view v_cpd_operational_monthly, v_cpd_operational_daily.
-- ============================================================

create or replace view v_cpd_operational_daily as
with
-- tutte le date economiche rilevanti (brand, giorno)
days as (
  select distinct brand, d from (
    select brand, created_at::date d               from orders
    union select brand, cod_status_at::date        from orders where cod_status_at is not null
    union select brand, date                        from ad_spend_daily
    union select brand, date                        from manual_costs where brand is not null
  ) x where brand is not null and d is not null
),
-- unit cost risolti per giorno (componenti brand/payment-level)
units as (
  select
    days.brand, days.d,
    (select amount     from get_applicable_cost_components(days.brand,'shipping',   days.d, array['shipment'],        'cod')  limit 1) as u_ship_cod,
    (select amount     from get_applicable_cost_components(days.brand,'shipping',   days.d, array['shipment'],        'card') limit 1) as u_ship_card,
    (select amount     from get_applicable_cost_components(days.brand,'fee_cod',    days.d, array['delivery'],        'cod')  limit 1) as u_fee_cod,
    (select amount     from get_applicable_cost_components(days.brand,'giacenza',   days.d, array['failed_delivery'], 'cod')  limit 1) as u_giac,
    (select percentage from get_applicable_cost_components(days.brand,'fee_payment',days.d, array['payment'],         'card') where calculation_method='percentage_of_payment' limit 1) as u_feecard_pct,
    (select amount     from get_applicable_cost_components(days.brand,'fee_payment',days.d, array['order'],           'card') where calculation_method='fixed_per_order'       limit 1) as u_feecard_fix
  from days
),
-- fatti per data economica
f_ship_cod as ( -- shipping COD attribuito a cod_status_at (PROXY spedizione)
  select brand, cod_status_at::date d, count(*) n
  from orders where channel='cod' and cod_status in ('shipped','delivered','giacenza','returned')
    and cod_status_at is not null group by 1,2
),
f_deliv_cod as ( -- consegne COD (data consegna = cod_status_at)
  select brand, cod_status_at::date d, count(*) n, sum(gross_total) gross
  from orders where channel='cod' and cod_status='delivered' and cod_status_at is not null group by 1,2
),
f_giac as ( -- giacenze (data evento)
  select brand, cod_status_at::date d, count(*) n
  from orders where channel='cod' and cod_status='giacenza' and cod_status_at is not null group by 1,2
),
f_card as ( -- carta (data ordine/pagamento = created_at; carta = consegna immediata proxy)
  select brand, created_at::date d, count(*) n, sum(gross_total) gross
  from orders where channel='card' group by 1,2
),
f_ad as ( select brand, date d, sum(spend) spend from ad_spend_daily group by 1,2 ),
f_man as ( select brand, date d, sum(amount) amount from manual_costs where brand is not null group by 1,2 )
select
  u.brand,
  u.d as date,
  -- ---- denominatore: consegne del periodo ----
  coalesce(fd.n,0)                                   as deliveries_cod,
  coalesce(fc.n,0)                                   as deliveries_card,
  coalesce(fd.n,0) + coalesce(fc.n,0)                as deliveries,
  -- ---- ricavi realizzati (REALE) ----
  coalesce(fd.gross,0) + coalesce(fc.gross,0)        as realized_revenue,
  -- ---- costi per componente (data economica coerente) ----
  coalesce(fa.spend,0)                                                         as advertising_cost,
  coalesce(fsc.n,0)*coalesce(u.u_ship_cod,0) + coalesce(fc.n,0)*coalesce(u.u_ship_card,0) as shipping_cost,
  coalesce(fd.n,0)*coalesce(u.u_fee_cod,0)                                     as fee_cod_cost,
  coalesce(fg.n,0)*coalesce(u.u_giac,0)                                        as giacenza_cost,
  coalesce(fc.gross,0)*coalesce(u.u_feecard_pct,0)/100 + coalesce(fc.n,0)*coalesce(u.u_feecard_fix,0) as fee_payment_cost,
  coalesce(fm.amount,0)                                                        as manual_cost,
  -- ---- metadati di qualità (multi-dimensionali, mai valori assunti) ----
  -- missing_components: componenti non configurati/non risolti in questa riga.
  --   Il set atteso completo è 9 famiglie: shipping, fee_cod, giacenza,
  --   fee_payment, cogs, packaging, reso, riconsegna, operating.
  (array_remove(array[
     case when u.u_ship_cod is null and u.u_ship_card is null then 'shipping' end,
     case when u.u_fee_cod is null then 'fee_cod' end,
     case when u.u_giac is null then 'giacenza' end,
     case when u.u_feecard_pct is null and u.u_feecard_fix is null then 'fee_payment' end,
     'cogs','packaging','reso','riconsegna','operating'  -- non ancora configurati
   ], null))                                          as missing_components,
  -- configuration_completeness: quota di famiglie di costo configurate (0..1).
  round(
    (9 - cardinality(array_remove(array[
       case when u.u_ship_cod is null and u.u_ship_card is null then 'shipping' end,
       case when u.u_fee_cod is null then 'fee_cod' end,
       case when u.u_giac is null then 'giacenza' end,
       case when u.u_feecard_pct is null and u.u_feecard_fix is null then 'fee_payment' end,
       'cogs','packaging','reso','riconsegna','operating'
     ], null)))::numeric / 9, 2)                      as configuration_completeness,
  -- is_partial: true se manca almeno una famiglia -> il CPD è PARZIALE
  -- (mai spacciato per completo). Oggi sempre true (COGS ecc. non configurati).
  (cardinality(array_remove(array[
     case when u.u_ship_cod is null and u.u_ship_card is null then 'shipping' end,
     case when u.u_fee_cod is null then 'fee_cod' end,
     case when u.u_giac is null then 'giacenza' end,
     case when u.u_feecard_pct is null and u.u_feecard_fix is null then 'fee_payment' end,
     'cogs','packaging','reso','riconsegna','operating'
   ], null)) > 0)                                     as is_partial,
  -- date_basis per componente: dichiara i proxy, non finge precisione.
  jsonb_build_object(
    'advertising','real (ad_spend_daily.date)',
    'fee_payment','real~ (orders.created_at)',
    'fee_cod','real~ (orders.cod_status_at = consegna)',
    'giacenza','real~ (orders.cod_status_at = evento)',
    'realized_revenue','real~ (orders.cod_status_at = consegna)',
    'shipping','PROXY (data spedizione assente: cod_status_at/created_at)',
    'manual','real (manual_costs.date)'
  )                                                   as date_basis,
  'shipping: data spedizione non disponibile (proxy cod_status_at/created_at)' as date_notes
from units u
left join f_ship_cod fsc on fsc.brand=u.brand and fsc.d=u.d
left join f_deliv_cod fd on fd.brand=u.brand and fd.d=u.d
left join f_giac fg      on fg.brand=u.brand  and fg.d=u.d
left join f_card fc      on fc.brand=u.brand  and fc.d=u.d
left join f_ad fa        on fa.brand=u.brand  and fa.d=u.d
left join f_man fm       on fm.brand=u.brand  and fm.d=u.d;

-- Aggregato mensile: somma i costi/consegne; i CPD si ricalcolano (mai media
-- di CPD giornalieri) → costi_totali_mese / consegne_mese.
create or replace view v_cpd_operational_monthly as
select
  brand,
  date_trunc('month', date)::date as month,
  sum(deliveries)        as deliveries,
  sum(deliveries_cod)    as deliveries_cod,
  sum(deliveries_card)   as deliveries_card,
  sum(realized_revenue)  as realized_revenue,
  sum(advertising_cost)  as advertising_cost,
  sum(shipping_cost)     as shipping_cost,
  sum(fee_cod_cost)      as fee_cod_cost,
  sum(giacenza_cost)     as giacenza_cost,
  sum(fee_payment_cost)  as fee_payment_cost,
  sum(manual_cost)       as manual_cost,
  -- qualità aggregata: completezza minima del mese e flag parziale
  min(configuration_completeness) as configuration_completeness,
  bool_or(is_partial)             as is_partial
from v_cpd_operational_daily
group by 1,2;
