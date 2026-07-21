-- 0025_message_plan_link
-- Collega un messaggio della chat al piano che ha proposto, così il bottone
-- "Approva ed esegui" resta disponibile anche dopo un reload della pagina.
alter table hermes_messages add column if not exists plan_id bigint;
create index if not exists idx_hermes_messages_plan on hermes_messages(plan_id) where plan_id is not null;
