-- ============================================================
-- Migration 0008 — mappa numero ordine WiDrop → shopify_id
--
-- WiDrop nei webhook identifica gli ordini col PROPRIO numero interno
-- (es. 57454), mai con l'ID Shopify. Questa tabella fa da ponte:
-- costruita col match sul nome cliente (dalle liste WiDrop) e usata dal
-- webhook per risolvere widrop_id → ordine Shopify.
-- ============================================================

create table widrop_order_map (
  widrop_id   text primary key,
  shopify_id  text not null,
  brand       text default 'onyx',
  matched_by  text,          -- 'name' | 'phone' | 'manual'
  created_at  timestamptz default now()
);
create index on widrop_order_map (shopify_id);
