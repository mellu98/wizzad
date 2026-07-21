-- 0029_task_archive
-- Archiviazione dei task completati: spariscono dalla board (e dal playground)
-- restando consultabili nell'archivio.
alter table hermes_tasks add column if not exists archived_at timestamptz;
create index if not exists idx_hermes_tasks_archived on hermes_tasks(brand, archived_at);
