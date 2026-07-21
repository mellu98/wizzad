-- 0030_task_priority_range
-- ROOT CAUSE dei "piani vuoti / report €0": priority era limitato a 1..3, ma i
-- piani con 4+ step usano priority=i+1 (4,5,6...) → l'insert dei task falliva in
-- blocco → piano con 0 task. Allargato il range.
alter table hermes_tasks drop constraint if exists hermes_tasks_priority_check;
alter table hermes_tasks add constraint hermes_tasks_priority_check check (priority >= 1 and priority <= 99);
