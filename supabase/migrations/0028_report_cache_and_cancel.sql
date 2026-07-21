-- 0028_report_cache_and_cancel
-- 1) stato 'cancelled' per i task (cestino): non verranno eseguiti.
alter table hermes_tasks drop constraint if exists hermes_tasks_status_check;
alter table hermes_tasks add constraint hermes_tasks_status_check
  check (status = any (array['todo','in_progress','review','done','blocked','cancelled']));

-- 2) cache del report di piano → idempotenza: niente ri-esecuzioni costose
--    dello stesso report se nulla è cambiato.
alter table hermes_plans add column if not exists last_report text;
alter table hermes_plans add column if not exists report_at timestamptz;
