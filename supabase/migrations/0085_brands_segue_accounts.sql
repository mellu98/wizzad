-- Un account nuovo deve esistere anche in `brands`, o venti tabelle lo rifiutano.
--
-- Venti tabelle hanno una FK verso `brands(id)` — fra cui `bibbia_sections`,
-- `hermes_tasks`, `cost_rules`, `orders` e `studio_folders` — ma gli account si
-- creavano solo in `accounts`. Risultato: tre tenant su cinque non potevano
-- creare una cartella nello Studio, scrivere nella Bibbia o aprire un task, e
-- l'errore che vedevano era «violates foreign key constraint
-- studio_folders_brand_fkey»: vero, incomprensibile, e senza indicazioni.
--
-- La garanzia sta nel DATABASE e non nella rotta che crea l'account, per la
-- stessa ragione dell'indice unico su `credit_ledger.spend_id`: qualunque
-- strada crei un tenant — la console, uno script, un webhook — il brand esiste
-- da subito. Una regola scritta solo nel codice vale finché tutti passano da
-- quel codice.
--
-- `brands` resta l'anagrafica (dominio Shopify, account Meta) e `accounts` il
-- tenant: non si duplicano, si allineano.
--
-- Applicazione: già applicata via MCP (apply_migration).
-- Rollback:
--   drop trigger if exists trg_brands_da_account on accounts;
--   drop function if exists brands_da_account();
--   (le righe di `brands` restano: cancellarle romperebbe le FK dei dati veri)

create or replace function brands_da_account() returns trigger
language plpgsql security definer as $$
begin
  insert into brands (id, name) values (new.brand, new.name)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists trg_brands_da_account on accounts;
create trigger trg_brands_da_account
  after insert on accounts
  for each row execute function brands_da_account();

-- Le righe mancanti, con il nome che l'account ha già.
insert into brands (id, name)
select a.brand, a.name from accounts a
where not exists (select 1 from brands b where b.id = a.brand)
on conflict (id) do nothing;
