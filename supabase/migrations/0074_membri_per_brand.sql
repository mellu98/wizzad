-- `account_members` parla anche per brand, come tutto il resto dell'app.
--
-- La tabella era nata con `account_id` (l'id numerico di `accounts`), ma
-- l'applicazione ragiona per `brand` ovunque — audit compreso, che cerca
-- proprio quella colonna. Risultato concreto, trovato inserendo il primo
-- tester: le query nuove che filtravano i membri per brand fallivano IN
-- SILENZIO (colonna inesistente → data null → lista vuota), e una lista vuota
-- è indistinguibile da «nessun membro».
--
-- La colonna `brand` si aggiunge, si riempie dalla relazione esistente, e un
-- trigger tiene le due chiavi d'accordo: inserisci col brand e l'id si
-- completa da solo, inserisci con l'id e si completa il brand. Nessuna delle
-- due può restare vuota, e un brand inesistente fa fallire l'insert invece di
-- creare un membro fantasma.
--
-- Rollback:
--   drop trigger trg_account_members_sync on account_members;
--   drop function account_members_sync();
--   alter table account_members drop column brand;

alter table account_members add column if not exists brand text;

update account_members m set brand = a.brand
from accounts a where a.id = m.account_id and m.brand is null;

create or replace function account_members_sync() returns trigger
language plpgsql as $$
begin
  if new.brand is null and new.account_id is not null then
    select brand into new.brand from accounts where id = new.account_id;
  elsif new.account_id is null and new.brand is not null then
    select id into new.account_id from accounts where brand = new.brand;
  end if;
  if new.brand is null or new.account_id is null then
    raise exception 'membro senza account: brand o account_id devono esistere in accounts';
  end if;
  return new;
end $$;

drop trigger if exists trg_account_members_sync on account_members;
create trigger trg_account_members_sync
  before insert or update on account_members
  for each row execute function account_members_sync();

alter table account_members alter column brand set not null;

-- La stessa persona una volta sola per brand: senza, un doppio invito crea due
-- posti e il conteggio contro `max_utenti` mente.
create unique index if not exists uq_member_brand_email
  on account_members (brand, lower(email));
