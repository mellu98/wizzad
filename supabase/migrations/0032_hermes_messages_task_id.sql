-- Il messaggio di Hermes che propone come organizzare il lavoro deve poter
-- riesporre il pulsante di approvazione anche dopo un reload della pagina.
-- Serve quindi il riferimento al task padre creato in quel messaggio, allo
-- stesso modo in cui plan_id riattacca il bottone "Approva ed esegui".
alter table hermes_messages
  add column if not exists task_id bigint references hermes_tasks(id) on delete set null;

create index if not exists hermes_messages_task_id_idx
  on hermes_messages (task_id) where task_id is not null;
