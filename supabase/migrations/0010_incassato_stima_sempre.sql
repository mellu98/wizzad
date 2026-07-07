-- ============================================================
-- Migration 0010 — incassato previsto: stima su TUTTI i COD in attesa
--
-- Prima si stimava solo sui COD in attesa da oltre 3 giorni. Ora la stima
-- col tasso di incasso storico si applica a tutti i COD ancora in attesa
-- (pending/shipped), anche quelli appena creati. La soglia dei 3 giorni
-- resta esposta a parte (previsto_recente) per chi vuole distinguerli.
-- ============================================================

create or replace view v_daily_incassato as
select
  o.brand,
  o.created_at::date as date,
  coalesce(sum(o.gross_total)
    filter (where o.channel = 'card' or o.cod_status = 'delivered'), 0) as incassato_reale,
  -- stima su TUTTI i COD in attesa (pending/shipped) col tasso storico
  coalesce(sum(o.gross_total) filter (
    where o.channel = 'cod' and o.cod_status in ('pending', 'shipped')
  ), 0) * coalesce(max(cr.rate), 0) as previsto_pending,
  coalesce(sum(o.gross_total) filter (
    where o.channel = 'cod' and o.cod_status in ('pending', 'shipped')
  ), 0) as cod_attesa_valore,
  -- quota della stima riferita ai COD recenti (< 3 giorni), per riferimento
  coalesce(sum(o.gross_total) filter (
    where o.channel = 'cod' and o.cod_status in ('pending', 'shipped')
      and o.created_at >= now() - interval '3 days'
  ), 0) * coalesce(max(cr.rate), 0) as previsto_recente
from orders o
left join v_cod_collection_rate cr on cr.brand = o.brand
group by o.brand, o.created_at::date;
