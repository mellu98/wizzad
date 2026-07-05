-- ============================================================
-- Migration 0005 — cattura eventi WiDrop (webhook)
--
-- widrop_events conserva il payload grezzo di ogni webhook ricevuto, così
-- possiamo ispezionare il formato e fare debug del mapping su cod_status.
-- Gli stati WiDrop vengono mappati sull'enum cod_status esistente
-- (es. "in transito" → 'shipped').
-- ============================================================

create table widrop_events (
  id            bigserial primary key,
  received_at   timestamptz not null default now(),
  payload       jsonb not null,
  order_ref     text,          -- identificativo estratto (order_number/tracking)
  raw_status    text,          -- stato grezzo WiDrop
  mapped_status text,          -- stato mappato su cod_status
  matched       boolean not null default false,  -- ordine trovato e aggiornato?
  note          text
);
create index on widrop_events (received_at);
