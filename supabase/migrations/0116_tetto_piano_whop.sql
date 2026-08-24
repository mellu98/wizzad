-- 0116 — Il tetto AI segue il piano, e la mappa Whop porta il link di checkout.
--
-- Tre pezzi:
--
-- 1. `ai_budget.origine` dice da dove viene il tetto: 'piano' (applicato dal
--    piano di abbonamento) o 'manuale' (scelto a mano dal superadmin). La
--    colonna `note` resta un appunto libero — era già usata così e prenderla
--    per la provenienza avrebbe cancellato appunti veri.
-- 2. `whop_prodotti.checkout_url` — il link di vendita del prodotto, accanto
--    alla mappatura: la plancia lo mostra per piano, senza cercarlo su Whop.
-- 3. `v_whop_attivita` estrae dal payload il prodotto che ha generato ogni
--    evento, così la plancia può dire «questo piano vende / questo è fermo».
--    E `v_admin_problemi` guadagna la spia `tetto_fuori_piano`: un account
--    attivo col tetto diverso da quello del suo piano, quando l'origine non è
--    una scelta manuale dichiarata.
--
-- Rollback:
--   drop view if exists v_whop_attivita;
--   alter table ai_budget drop column if exists origine;
--   alter table whop_prodotti drop column if exists checkout_url;
--   (v_admin_problemi: ricreare dalla 0xxx precedente senza il ramo tetto_fuori_piano)

alter table ai_budget add column if not exists origine text
  check (origine in ('piano', 'manuale'));

alter table whop_prodotti add column if not exists checkout_url text;

create or replace view v_whop_attivita with (security_invoker = on) as
select
  webhook_id, tipo, esito, brand, ricevuto_il,
  coalesce(
    payload->'data'->>'plan_id',
    payload->'data'->'plan'->>'id',
    payload->'data'->>'product_id',
    payload->'data'->'product'->>'id',
    payload->'data'->>'access_pass_id'
  ) as prodotto
from whop_eventi;

create or replace view v_admin_problemi with (security_invoker = on) as
select 'run_errore'::text as tipo, r.brand,
  (coalesce(r.agent, 'agente') || ': ') || left(coalesce(r.error, 'errore non registrato'), 160) as descrizione,
  r.started_at as quando, 3 as gravita
from agent_runs r
where r.status = 'error' and r.started_at >= now() - interval '14 days'
union all
select 'run_appesa', r.brand,
  coalesce(r.agent, 'agente') || ': in corso da oltre un''ora',
  r.started_at, 2
from agent_runs r
where r.status = 'running' and r.started_at < now() - interval '1 hour'
union all
select 'job_fallito', j.brand,
  (coalesce(j.kind, 'job') || ': ') || left(coalesce(j.error, 'fallito'), 160),
  j.created_at, 2
from studio_jobs j
where j.status in ('failed', 'error') and j.created_at >= now() - interval '14 days'
union all
select 'prenotazione_appesa', s.brand,
  ('spesa AI prenotata e mai consolidata: ' || round(coalesce(s.reserved, 0), 2)::text) || ' EUR',
  s.created_at, 2
from ai_spend s
where s.status = 'reserved' and s.created_at < now() - interval '2 hours'
union all
select 'tetto_ai_zero', a.brand,
  'tetto giornaliero AI a zero: nessuna generazione puo'' partire',
  now(), 1
from accounts a
left join ai_budget b on b.brand = a.brand
where a.status = 'active' and coalesce(b.daily_cap, 0) = 0
union all
-- Il tetto che diverge dal piano: o il piano è cambiato e il tetto no, o
-- qualcuno l'ha toccato senza dichiararlo. Un override VOLUTO si dichiara
-- (origine = 'manuale') e la spia tace.
select 'tetto_fuori_piano', a.brand,
  'tetto AI a ' || round(coalesce(b.daily_cap, 0))::text || ' EUR/g, il piano «' || a.plan || '» prevede ' || round(p.tetto_ai)::text || ' EUR/g',
  now(), 1
from accounts a
join billing_plans p on p.slug = a.plan and p.tetto_ai is not null
left join ai_budget b on b.brand = a.brand
where a.status = 'active'
  and coalesce(b.daily_cap, 0) <> p.tetto_ai
  and coalesce(b.origine, '') <> 'manuale'
union all
select 'pagamento_insoluto', a.brand,
  'pagamento in stato: ' || a.pagamento_stato,
  now(), 3
from accounts a
where a.pagamento_stato = 'insoluto';
