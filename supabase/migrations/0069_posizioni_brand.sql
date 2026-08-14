-- Più brand sotto lo stesso cliente, e quanto costa una posizione in più.
--
-- Il modello non cambia: **un brand resta una riga di `accounts`**. Quello che
-- si aggiunge è il legame che dice chi paga per chi.
--
--   owner_brand = null → è il brand principale, quello che ha l'abbonamento;
--   owner_brand = 'x'  → è una posizione in più sotto 'x'.
--
-- L'alternativa sarebbe stata una tabella `organizzazioni` sopra `accounts`,
-- e avrebbe voluto dire riscrivere il filtro per brand in una cinquantina di
-- query che oggi funzionano. Il legame fa la stessa cosa e non tocca niente.
--
-- Il prezzo sta sul piano, non nel codice: un cliente enterprise può avere le
-- posizioni a un prezzo diverso senza un deploy.
--
-- Rollback:
--   alter table accounts drop column owner_brand;
--   alter table billing_plans drop column prezzo_brand_extra;

alter table accounts      add column if not exists owner_brand text;
alter table billing_plans add column if not exists prezzo_brand_extra numeric not null default 5.90;

create index if not exists idx_accounts_owner on accounts (owner_brand)
  where owner_brand is not null;

-- Una posizione non può essere padrona di se stessa, né di un'altra posizione:
-- il livello è uno solo, e permetterne due farebbe nascere catene di
-- fatturazione che nessuno saprebbe leggere.
alter table accounts drop constraint if exists chk_owner_non_se_stesso;
alter table accounts add constraint chk_owner_non_se_stesso check (owner_brand is null or owner_brand <> brand);

-- `max_brand` sul piano cambia significato, e va detto: non è più il tetto
-- massimo, è quante posizioni sono INCLUSE nel canone. Oltre, si paga.
comment on column billing_plans.max_brand is
  'Posizioni brand incluse nel canone. Oltre questo numero ognuna costa prezzo_brand_extra.';
comment on column accounts.owner_brand is
  'null = brand principale con abbonamento; valorizzato = posizione in piu'' sotto quel brand.';
