-- 0112 — La coda si vede, e il ritmo si misura.
--
-- «Quante generazioni stanno girando» non aveva una risposta leggibile: stava
-- dentro `studio_jobs` mescolata a tutto lo storico, e nessuna pagina la
-- mostrava. Il picco misurato e' di 22 job in volo insieme — nessuno lo
-- sapeva, e non c'era modo di saperlo senza scrivere una query a mano.
--
-- Due viste, e nessuna scrive niente: il ritmo si calcola, come tutto il resto.
--
-- ROLLBACK: drop view if exists v_coda_stato, v_ritmo_generazione;

create or replace view v_coda_stato
with (security_invoker = on) as
select
  j.brand,
  count(*) filter (where j.status in ('queued','running'))                    as in_volo,
  count(*) filter (where j.status = 'running' and j.kind = 'image')           as immagini,
  count(*) filter (where j.status = 'running' and j.kind = 'video')           as clip,
  -- Da quanto aspetta la piu' vecchia: e' il numero che dice se la coda si
  -- muove o e' impantanata. Un job in volo da venti minuti non e' «in corso»,
  -- e' un job che nessuno ha chiuso.
  round(max(extract(epoch from (now() - j.created_at)))
        filter (where j.status in ('queued','running')))                      as attesa_max_s,
  count(*) filter (where j.status in ('queued','running')
                     and j.created_at < now() - interval '20 minutes')        as appesi,
  count(distinct j.project_id) filter (where j.status in ('queued','running')) as progetti
from studio_jobs j
group by j.brand
having count(*) filter (where j.status in ('queued','running')) > 0;

-- Quanto ci mette una generazione, per tipo. E' la MEDIANA che serve a dire
-- «fra quanto finisce»: la media la sposta una clip da 15 secondi in mezzo a
-- cento da 5. Ed e' il MASSIMO che serve a decidere quanto aspettare prima di
-- dichiarare finito un batch — quattro minuti di pazienza contro
-- diciannove minuti di coda peggiore e' come si perdono delle scene.
create or replace view v_ritmo_generazione
with (security_invoker = on) as
select
  kind,
  count(*)                                                                    as campioni,
  round(percentile_cont(0.5) within group (
        order by extract(epoch from (finished_at - created_at))))              as mediana_s,
  round(percentile_cont(0.9) within group (
        order by extract(epoch from (finished_at - created_at))))              as p90_s,
  round(max(extract(epoch from (finished_at - created_at))))                   as max_s
from studio_jobs
where status = 'done' and finished_at is not null and created_at is not null
group by kind;

revoke all on v_coda_stato, v_ritmo_generazione from anon, authenticated;
