-- `widrop_events` non aveva il brand: 16.888 righe globali, lette da
-- qualunque tenant. L'audit dei tenant non poteva segnalarlo, perché guarda
-- solo le tabelle che HANNO la colonna — «una tabella nuova che non è in
-- elenco non viene mai segnalata, e un audit che tace sembra un audit che
-- passa». Un tenant solo-Studio vedeva gli ordini COD di un altro cliente.
alter table widrop_events add column if not exists brand text references brands(id) on delete cascade;

-- Backfill dichiarato: ONYX è l'unico tenant con WiDrop collegato, quindi
-- ogni evento finora ricevuto è suo — anche i 4.120 che non trovano un
-- ordine nella mappa (sono gli «eventi non agganciati» della pagina).
update widrop_events e set brand = m.brand
  from widrop_order_map m where m.widrop_id = e.order_ref and e.brand is null;
update widrop_events set brand = 'onyx' where brand is null;

alter table widrop_events alter column brand set not null;
create index if not exists widrop_events_brand_idx on widrop_events (brand, received_at desc);

-- Rollback:
--   drop index if exists widrop_events_brand_idx;
--   alter table widrop_events drop column if exists brand;
