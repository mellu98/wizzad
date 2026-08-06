-- Referenze visuali del prodotto: le foto REALI che entrano nelle generazioni.
--
-- Il catalogo degli shot (quali servono, come scattarli) sta nel codice
-- (dashboard/lib/studio/prodotto.ts): qui stanno solo le foto caricate.
-- Più foto per lo stesso shot sono ammesse: si sceglie la migliore.
--
-- Rollback: drop table product_shots;

create table if not exists product_shots (
  id bigint generated always as identity primary key,
  brand text not null,
  shot_id text not null,
  url text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_shots_brand on product_shots (brand, shot_id);

-- Solo service-role: nessuna policy anon.
alter table product_shots enable row level security;
