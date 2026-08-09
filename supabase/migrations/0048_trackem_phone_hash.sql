-- L'appiglio COD: l'impronta SHA-256 del telefono sull'evento.
--
-- Gli ordini COD hanno sempre il telefono; la thank-you page invece non
-- sempre parte. Senza un'impronta salvata, quegli ordini si agganciavano solo
-- alla checkout_window (un indizio) o restavano `none`. L'hash non è un dato
-- in chiaro: stessa normalizzazione della Conversions API, mai reversibile.
--
-- Rollback: drop index idx_trackem_events_phone;
--           alter table trackem_events drop column phone_hash;

alter table trackem_events add column if not exists phone_hash text;
create index if not exists idx_trackem_events_phone on trackem_events (brand, phone_hash) where phone_hash is not null;
