-- Budget per modello e resoconto di spesa per progetto.
-- (applicata anche via MCP: model_budget_and_project_spend)
--
-- 1) ai_spend.model_ref e project_id: ogni riga di spesa sa da quale motore
--    e per quale ad. Senza, né il tetto per modello né il resoconto esistono.
-- 2) ai_models.daily_cap: tetto giornaliero in euro per singolo motore.
--    NULL = nessun tetto dedicato, vale solo quello globale.
-- 3) v_ai_model_spend_today: prenotato+speso di oggi contro il tetto del modello.
-- 4) v_studio_project_spend: il costo di sviluppo di ogni ad, per natura.
--
-- Rollback: drop view v_studio_project_spend; drop view v_ai_model_spend_today;
--           alter table ai_models drop column daily_cap;
--           alter table ai_spend drop column model_ref, drop column project_id;

alter table ai_spend add column if not exists model_ref bigint references ai_models(id);
alter table ai_spend add column if not exists project_id bigint;
alter table ai_models add column if not exists daily_cap numeric;

create or replace view v_ai_model_spend_today as
select
  m.brand, m.id as model_ref, m.kind, m.model_id, m.label, m.daily_cap,
  coalesce(sum(case when s.status = 'reserved' then s.reserved else 0 end), 0) as prenotato,
  coalesce(sum(case when s.status = 'settled' then coalesce(s.actual, s.reserved) else 0 end), 0) as speso,
  case when m.daily_cap is null then null
       else m.daily_cap
            - coalesce(sum(case when s.status = 'reserved' then s.reserved
                                when s.status = 'settled' then coalesce(s.actual, s.reserved)
                                else 0 end), 0)
  end as residuo
from ai_models m
left join ai_spend s
  on s.model_ref = m.id and s.day = (now() at time zone 'Europe/Rome')::date
group by m.brand, m.id, m.kind, m.model_id, m.label, m.daily_cap;

create or replace view v_studio_project_spend as
select
  p.brand, p.id as project_id, p.name,
  count(j.id) filter (where j.kind = 'image') as immagini,
  count(j.id) filter (where j.kind = 'video') as clip,
  count(j.id) filter (where j.status = 'error') as falliti,
  coalesce(sum(case when j.status = 'done' then coalesce(j.cost_actual, j.cost_estimate) else 0 end), 0) as speso,
  coalesce(sum(case when j.status in ('queued','running') then j.cost_estimate else 0 end), 0) as prenotato,
  coalesce(sum(case when j.status = 'done' and j.kind = 'image' then coalesce(j.cost_actual, j.cost_estimate) else 0 end), 0) as speso_immagini,
  coalesce(sum(case when j.status = 'done' and j.kind = 'video' then coalesce(j.cost_actual, j.cost_estimate) else 0 end), 0) as speso_clip,
  min(j.created_at) as prima_generazione,
  max(j.finished_at) as ultima_generazione
from studio_projects p
left join studio_jobs j on j.project_id = p.id
group by p.brand, p.id, p.name;
