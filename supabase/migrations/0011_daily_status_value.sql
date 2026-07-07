-- ============================================================
-- Migration 0011 — valore € per stato spedizione, per giorno
--
-- Per il grafico "stato spedizioni": ogni giorno, il valore lordo (€) degli
-- ordini suddiviso per stato del pacco. Le carte contano come "consegnato"
-- (pagate e spedite subito, nessuno stato COD da tracciare).
-- ============================================================

create or replace view v_daily_cod_status_value as
select
  brand,
  created_at::date as date,
  coalesce(sum(gross_total) filter (
    where channel = 'card' or (channel = 'cod' and cod_status = 'delivered')), 0) as val_delivered,
  coalesce(sum(gross_total) filter (
    where channel = 'cod' and cod_status = 'shipped'), 0) as val_shipped,
  coalesce(sum(gross_total) filter (
    where channel = 'cod' and cod_status = 'pending'), 0) as val_pending,
  coalesce(sum(gross_total) filter (
    where channel = 'cod' and cod_status = 'giacenza'), 0) as val_giacenza,
  coalesce(sum(gross_total) filter (
    where channel = 'cod' and cod_status = 'returned'), 0) as val_returned,
  coalesce(sum(gross_total) filter (
    where channel = 'cod' and cod_status = 'cancelled'), 0) as val_cancelled
from orders
group by brand, created_at::date;
