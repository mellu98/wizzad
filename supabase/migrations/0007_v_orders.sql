-- ============================================================
-- Migration 0007 — view v_orders (economia per singolo ordine)
--
-- Per ogni ordine calcola pezzi, guadagno atteso (come il "Guadagno" di
-- WiDrop: totale − spedizione − fee, senza ads/COGS), se è incassato e
-- l'eventuale costo di giacenza. Nessun valore salvato: tutto da view.
-- ============================================================

create or replace view v_orders as
with pcs as (
  select o.id, coalesce(sum((it->>'qty')::numeric), 1) as pieces
  from orders o
  left join lateral jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) it on true
  group by o.id
)
select
  o.id, o.brand, o.shopify_id, o.order_number, o.created_at, o.channel,
  o.cod_status, o.cod_status_at, o.gross_total,
  coalesce(p.pieces, 1) as pieces,
  case
    when o.channel = 'card'
      then o.gross_total
           - get_cost(o.brand, 'shipping_card', o.created_at::date)
           - (o.gross_total * get_cost(o.brand, 'fee_shopify_pct', o.created_at::date) / 100
              + get_cost(o.brand, 'fee_shopify_fix', o.created_at::date))
    else o.gross_total
         - get_cost(o.brand, 'shipping_cod', o.created_at::date)
         - get_cost(o.brand, 'fee_cod', o.created_at::date)
  end as expected_margin,
  (o.channel = 'card' or (o.channel = 'cod' and o.cod_status = 'delivered')) as incassato,
  case when o.cod_status = 'giacenza'
       then get_cost(o.brand, 'giacenza', o.created_at::date) else 0 end as giacenza_cost
from orders o
left join pcs p on p.id = o.id;
