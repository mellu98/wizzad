-- 0023_hermes_autonomy_and_cost
-- 1) Interruttore di autonomia globale per brand.
--    'testing'  = massima autonomia: gli agenti completano i task da soli,
--                 il CEO allinea DOPO (feedback a fine task).
--    'guarded'  = le consegne passano in review prima di dirsi fatte.
-- 2) Costo per azione: vista che aggrega i run di telemetria per task,
--    così ogni azione mostra token e € spesi per produrla. (Nessun valore
--    calcolato scritto in tabella: è una view, come da regole.)

create table if not exists hermes_config (
  brand text primary key,
  autonomy text not null default 'testing',
  updated_at timestamptz not null default now()
);
insert into hermes_config (brand, autonomy) values ('onyx', 'testing')
  on conflict (brand) do nothing;

create or replace view v_hermes_task_cost as
select
  task_id,
  count(*)::int                          as runs,
  coalesce(sum(input_tokens), 0)::bigint  as input_tokens,
  coalesce(sum(output_tokens), 0)::bigint as output_tokens,
  coalesce(sum(total_tokens), 0)::bigint  as tokens,
  coalesce(sum(cost_eur), 0)::numeric     as cost_eur
from hermes_runs
where task_id is not null
group by task_id;

-- Costo per piano (somma dei task del piano).
create or replace view v_hermes_plan_cost as
select
  t.plan_id,
  count(distinct r.task_id)::int          as tasks_with_runs,
  coalesce(sum(r.total_tokens), 0)::bigint as tokens,
  coalesce(sum(r.cost_eur), 0)::numeric    as cost_eur
from hermes_runs r
join hermes_tasks t on t.id = r.task_id
where t.plan_id is not null
group by t.plan_id;
