-- ============================================================
-- Migration 0009 — incassato previsto (predittivo sul COD)
--
-- Il "fatturato" (v_daily_pnl.revenue) conta solo carta + COD CONSEGNATO.
-- Sul COD in attesa non abbiamo dati certi: stimiamo quanto verrà davvero
-- incassato col TASSO DI INCASSO storico (quota consegnata sugli ultimi 100
-- COD risolti). Nessun valore scritto in tabella: solo view.
-- ============================================================

-- 1) Tasso di incasso storico per brand.
--    Base = ultimi 100 COD "risolti" (consegnato / reso / giacenza).
--    'cancelled' escluso: annullato prima della spedizione, non è un
--    fallimento di consegna e falserebbe il tasso.
create or replace view v_cod_collection_rate as
select
  brand,
  coalesce(
    sum(gross_total) filter (where cod_status = 'delivered')
    / nullif(sum(gross_total), 0), 0
  )::numeric as rate,
  count(*) as base_orders
from (
  select
    brand, gross_total, cod_status,
    row_number() over (partition by brand order by created_at desc) as rn
  from orders
  where channel = 'cod'
    and cod_status in ('delivered', 'returned', 'giacenza')
) t
where rn <= 100
group by brand;

-- 2) Incassato per giorno (stessa granularità di v_daily_pnl).
--    - incassato_reale       = carta + COD consegnato (già "in cassa")
--    - previsto_pending      = COD in attesa DA OLTRE 3 GIORNI * tasso storico
--                              (< 3 giorni è troppo presto: potrebbe consegnare)
--    - cod_attesa_valore     = valore lordo di tutto il COD ancora in attesa
create or replace view v_daily_incassato as
select
  o.brand,
  o.created_at::date as date,
  coalesce(sum(o.gross_total)
    filter (where o.channel = 'card' or o.cod_status = 'delivered'), 0) as incassato_reale,
  coalesce(sum(o.gross_total) filter (
    where o.channel = 'cod'
      and o.cod_status in ('pending', 'shipped')
      and o.created_at < now() - interval '3 days'
  ), 0) * coalesce(max(cr.rate), 0) as previsto_pending,
  coalesce(sum(o.gross_total) filter (
    where o.channel = 'cod' and o.cod_status in ('pending', 'shipped')
  ), 0) as cod_attesa_valore
from orders o
left join v_cod_collection_rate cr on cr.brand = o.brand
group by o.brand, o.created_at::date;
