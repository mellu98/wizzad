-- La plancia del superadmin: cosa succede, chi lo fa, e quanto costa.
--
-- Tre pezzi che mancavano:
--   1. il registro di cosa è successo (audit): si vedevano le run degli
--      agenti, non chi è entrato, chi ha cambiato brand, chi ha toccato un
--      account. Senza, «cosa ha fatto questo cliente» è una supposizione.
--   2. i limiti e lo stato commerciale di ogni account, in un posto solo.
--   3. i pagamenti — oggi tenuti a mano, domani da Stripe: le colonne sono le
--      stesse, cambia solo chi le scrive.
--
-- In più `agent_runs` guadagna la colonna brand: era rimasta senza tenant.
--
-- Applicata su fpmdjyibriirwkvuweua il 2026-08-13.
-- Rollback: drop view v_admin_problemi, v_admin_account; drop table audit_log;
--           alter table agent_runs drop column brand;  (le colonne aggiunte ad
--           accounts si possono lasciare: sono additive e nullable)

alter table agent_runs add column if not exists brand text not null default 'onyx';
create index if not exists idx_agent_runs_brand on agent_runs (brand, started_at desc);

create table if not exists audit_log (
  id          bigserial primary key,
  brand       text,                          -- il tenant toccato (null = piattaforma)
  attore      text,                          -- email di chi ha agito, o 'sistema'
  ruolo       text,
  azione      text not null,
  oggetto     text,
  esito       text not null default 'ok',    -- ok | negato | errore
  dettaglio   jsonb,                         -- mai segreti: le chiavi sensibili sono omesse a monte
  ip          text,
  creato_il   timestamptz not null default now()
);

create index if not exists idx_audit_brand  on audit_log (brand, creato_il desc);
create index if not exists idx_audit_azione on audit_log (azione, creato_il desc);
create index if not exists idx_audit_attore on audit_log (attore, creato_il desc);

alter table accounts add column if not exists note               text;
alter table accounts add column if not exists sospeso_motivo     text;
alter table accounts add column if not exists attivato_il        date;
alter table accounts add column if not exists prova_fino_al      date;
alter table accounts add column if not exists max_brand          int not null default 1;
alter table accounts add column if not exists max_utenti         int not null default 3;
alter table accounts add column if not exists moduli             text[] not null default '{}';
alter table accounts add column if not exists fatturazione_email text;
alter table accounts add column if not exists piva               text;
alter table accounts add column if not exists pagamento_metodo   text;
alter table accounts add column if not exists pagamento_rif      text;
alter table accounts add column if not exists pagamento_stato    text not null default 'nessuno';
alter table accounts add column if not exists ultimo_pagamento   date;
alter table accounts add column if not exists rinnovo_il         date;

-- Quanto costa e quanto rende ogni tenant, in una riga.
create or replace view v_admin_account as
select
  a.id, a.brand, a.name, a.plan, a.status,
  a.monthly_price, a.pagamento_stato, a.pagamento_metodo, a.pagamento_rif,
  a.rinnovo_il, a.ultimo_pagamento, a.fatturazione_email, a.piva,
  a.prova_fino_al, a.attivato_il, a.max_brand, a.max_utenti, a.sospeso_motivo, a.note,
  (select count(*) from account_members m where m.account_id = a.id)               as utenti,
  coalesce((select sum(coalesce(s.actual, s.reserved)) from ai_spend s
             where s.brand = a.brand and s.status = 'settled'
               and s.created_at >= now() - interval '30 days'), 0)                 as ai_30g,
  coalesce((select sum(coalesce(s.actual, s.reserved)) from ai_spend s
             where s.brand = a.brand and s.status = 'settled'), 0)                 as ai_totale,
  (select b.daily_cap from ai_budget b where b.brand = a.brand)                    as tetto_ai,
  (select count(*) from studio_projects p where p.brand = a.brand)                 as progetti,
  (select count(*) from studio_jobs j where j.brand = a.brand
     and j.created_at >= now() - interval '30 days')                               as job_30g,
  (select count(*) from agent_runs r where r.brand = a.brand
     and r.status = 'error' and r.started_at >= now() - interval '7 days')         as errori_7g,
  (select max(l.creato_il) from audit_log l where l.brand = a.brand)               as ultima_azione
from accounts a;

-- Cosa è rotto adesso, in ordine di gravità. Nessun allarme inventato: ogni
-- riga viene da un fatto registrato.
create or replace view v_admin_problemi as
  select 'run_errore'::text as tipo, r.brand,
         coalesce(r.agent, 'agente') || ': ' || left(coalesce(r.error, 'errore non registrato'), 160) as descrizione,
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
         coalesce(j.kind, 'job') || ': ' || left(coalesce(j.error, 'fallito'), 160),
         j.created_at, 2
    from studio_jobs j
   where j.status in ('failed', 'error') and j.created_at >= now() - interval '14 days'
  union all
  select 'prenotazione_appesa', s.brand,
         'spesa AI prenotata e mai consolidata: ' || round(coalesce(s.reserved, 0), 2)::text || ' EUR',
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
  select 'pagamento_insoluto', a.brand,
         'pagamento in stato: ' || a.pagamento_stato,
         now(), 3
    from accounts a
   where a.pagamento_stato = 'insoluto';

alter table audit_log enable row level security;
