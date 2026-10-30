-- La copia di sicurezza del ricalcolo degli stati WiDrop.
--
-- Perché serve. La traduzione degli stati WiDrop era sbagliata dove costa:
-- CLOSED valeva «consegnato», ma sugli eventi veri arriva subito dopo NEW,
-- prima che il pacco sia dato a BRT — è l'ordine CONFERMATO (l'alternativa è
-- CANCELED). Così ordini mai partiti diventavano fatturato, e i «in viaggio»
-- arrivati dopo venivano respinti come retrocessioni (1.197 eventi su 12
-- ordini). Il ricalcolo (supabase/data/widrop-ricalcolo.sql) rigioca la
-- storia di ogni ordine agganciato con la traduzione giusta e riscrive
-- cod_status e cod_status_at; prima di riscrivere, ogni riga toccata si copia
-- qui com'era. Un ricalcolo senza copia non si disfa.
create table if not exists widrop_ricalcolo_backup (
  id               bigserial primary key,
  fatto_il         timestamptz not null default now(),
  brand            text not null references brands(id) on delete cascade,
  order_id         bigint not null references orders(id) on delete cascade,
  cod_status       text,         -- com'era
  cod_status_at    timestamptz,
  nuovo_status     text,         -- com'è diventato
  nuovo_status_at  timestamptz
);
create index if not exists widrop_ricalcolo_backup_brand_idx
  on widrop_ricalcolo_backup (brand, fatto_il desc);

alter table widrop_ricalcolo_backup enable row level security;
revoke all on widrop_ricalcolo_backup from anon, authenticated;

-- Applicazione: editor SQL di Supabase, prima del passo 2 del ricalcolo.
-- Rollback: rimettere gli ordini com'erano (passo 3 del ricalcolo), poi
--   drop table if exists widrop_ricalcolo_backup;
