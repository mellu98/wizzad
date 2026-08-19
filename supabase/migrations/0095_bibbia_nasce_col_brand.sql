-- La Bibbia nasce col brand, non con una migration scritta a mano.
--
-- La struttura della Bibbia (le 20 sezioni) viveva solo nelle righe di
-- bibbia_sections: onyx le aveva dal seed iniziale, max le ha ricevute con
-- la migration 0054, e ogni brand creato dopo dalla console è nato SENZA —
-- pagina a 0/0, gruppi vuoti, e la compilazione dalla landing che non
-- trovava righe da scrivere e dichiarava «senza materiale nella pagina»
-- anche con la pagina piena.
--
-- La garanzia sta nel database, come per trg_brands_da_account (0085):
-- qualunque strada crei un brand — console, script, webhook — le sezioni
-- esistono da subito. Una regola scritta solo nella rotta vale finché tutti
-- passano da quella rotta.
--
-- Il modello è la struttura di piattaforma: le sezioni di 'onyx' con
-- folder_id null. Si copia la FORMA (gruppo, path, titolo, hint, lock),
-- mai il CONTENUTO: la Bibbia di un cliente parte vuota, non con i dati di
-- un altro. Stessa filosofia di seed_catalogo_modelli (0092).
--
-- Rollback:
--   drop trigger if exists trg_bibbia_da_brand on brands;
--   drop function if exists seed_bibbia_brand(text);
--   (le righe seminate si riconoscono da content = '' e si possono
--    eliminare con: delete from bibbia_sections where brand = '<brand>'
--    and folder_id is null and content = '';)

create or replace function seed_bibbia_brand(p_brand text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  -- Idempotente: si inserisce solo ciò che manca, e un brand già seminato
  -- (o già compilato) non viene toccato.
  insert into bibbia_sections (brand, section_group, path, title, hint, locked, content)
  select p_brand, s.section_group, s.path, s.title, s.hint, s.locked, ''
  from bibbia_sections s
  where s.brand = 'onyx' and s.folder_id is null
    and not exists (
      select 1 from bibbia_sections m
      where m.brand = p_brand and m.path = s.path and m.folder_id is null
    );
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Il trigger: ogni brand nuovo riceve la struttura nello stesso istante in
-- cui esiste. Se il modello di piattaforma fosse vuoto (installazione
-- fresca), la funzione semplicemente non inserisce niente: nessun errore.
create or replace function trg_seed_bibbia()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform seed_bibbia_brand(new.id);
  return new;
end;
$$;

drop trigger if exists trg_bibbia_da_brand on brands;
create trigger trg_bibbia_da_brand
after insert on brands
for each row execute function trg_seed_bibbia();

-- Backfill: i brand già esistenti rimasti senza struttura (nevo, gabriel,
-- matteo-marchionne, rick e ogni altro a zero) la ricevono adesso.
select b.id, seed_bibbia_brand(b.id) as sezioni_seminate
from brands b
where not exists (
  select 1 from bibbia_sections s where s.brand = b.id and s.folder_id is null
);
