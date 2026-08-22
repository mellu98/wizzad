-- 0110 — Il rubinetto: crediti erogati a settimana, e non cumulabili.
--
-- COSA MANCAVA, e non era un dettaglio: la piattaforma sapeva VENDERE crediti
-- (pacchetti, ledger, saldo) ma non sapeva EROGARLI. Nessun ciclo di 28
-- giorni, nessuna tabella di marcia settimanale, e soprattutto nessun modo di
-- far scadere un credito: `v_credit_saldo` somma tutto il libro mastro
-- dall'inizio dei tempi, quindi un credito regalato lunedi' restava li' per
-- sempre. Con i piani A/B/C quel saldo cresce di 30-199 € ogni ciclo senza mai
-- calare: «non cumulabile» diventa «cumulabile», e il costo per noi perde il
-- suo tetto.
--
-- LA SCADENZA E' UNA RIGA, NON UN FILTRO. Quando la settimana finisce, il
-- residuo non usato viene stornato con una riga negativa `scaduto`. Filtrare
-- via i crediti scaduti al momento della somma sembra piu' semplice ed e'
-- sbagliato: il consumo della settimana scorsa e' gia' registrato, e togliere
-- solo il positivo lascerebbe il negativo scoperto — il cliente si
-- ritroverebbe un saldo sotto zero senza aver speso niente in piu'. E' la
-- stessa regola dello storno: si aggiunge una riga, non si cancella.
--
-- ROLLBACK:
--   drop view if exists v_credit_bucket;
--   alter table credit_ledger drop column if exists scade_il, drop column if exists ciclo;
--   alter table billing_plans drop column if exists ciclo_giorni,
--     drop column if exists crediti_settimane, drop column if exists funzioni;
--   alter table accounts drop column if exists ciclo_iniziato_il, drop column if exists funzioni;
--   delete from billing_plans where slug in ('piano_a','piano_b','piano_c');

-- 28 giorni, non un mese: quattro settimane esatte. Un ciclo «mensile» avrebbe
-- settimane di lunghezza diversa, e un mese da 31 giorni regalerebbe tre
-- giorni di rubinetto in piu' di febbraio allo stesso prezzo.
alter table billing_plans add column if not exists ciclo_giorni integer not null default 28;

-- La tabella di marcia, una voce per settimana. NON si tiene anche il totale:
-- sarebbero due verita' sullo stesso numero, e il giorno in cui qualcuno
-- ritocca una settimana senza aggiornare il totale il conto non torna piu'.
alter table billing_plans add column if not exists crediti_settimane numeric[] not null default '{}';

-- Le funzioni fini del piano, quelle che non sono un modulo intero.
alter table billing_plans add column if not exists funzioni text[] not null default '{}';

comment on column billing_plans.crediti_settimane is
  'Euro di generazione erogati in ciascuna settimana del ciclo. Non cumulabili: il residuo scade. Il totale del ciclo e la somma di questo array, non una colonna a parte.';

alter table accounts add column if not exists funzioni text[];
-- Senza questa data «che settimana e'» non ha risposta, e il rubinetto non sa
-- cosa erogare. Un account con un piano che eroga e questa colonna vuota e' un
-- rubinetto chiuso in silenzio: la plancia lo segnala.
alter table accounts add column if not exists ciclo_iniziato_il date;

alter table credit_ledger add column if not exists scade_il timestamptz;
-- Quale erogazione e': serve all'idempotenza. Il cron puo' girare due volte
-- nello stesso minuto, e senza questo un cliente prenderebbe due settimane.
alter table credit_ledger add column if not exists ciclo text;

create unique index if not exists credit_ledger_erogazione_uq
  on credit_ledger (brand, ciclo) where ciclo is not null and tipo = 'erogazione';
create unique index if not exists credit_ledger_scadenza_uq
  on credit_ledger (brand, ciclo) where ciclo is not null and tipo = 'scaduto';
create index if not exists credit_ledger_scadenza_idx
  on credit_ledger (scade_il) where scade_il is not null and tipo = 'erogazione';

-- I crediti EROGATI scadono a fine settimana; quelli COMPRATI no. Tenerli in
-- un numero solo renderebbe impossibile dire al cliente quanto perde stasera.
--
-- La regola di prelievo: **il consumo svuota prima il secchio che scade**.
-- E' l'unico ordine che non danneggia il cliente — consumare prima i crediti
-- comprati significherebbe fargli scadere quelli regalati mentre paga i suoi.
create or replace view v_credit_bucket
with (security_invoker = on) as
with mov as (
  select
    brand,
    sum(importo_eur) filter (where tipo = 'erogazione')                  as erogato,
    sum(importo_eur) filter (where tipo = 'scaduto')                     as scaduto,
    sum(importo_eur) filter (where tipo = 'consumo')                     as consumato,
    sum(importo_eur) filter (where tipo not in ('erogazione','scaduto','consumo')) as comprato
  from credit_ledger group by brand
)
select
  brand,
  coalesce(erogato, 0)                                                   as erogato_lordo,
  coalesce(scaduto, 0)                                                   as scaduto,
  coalesce(comprato, 0)                                                  as comprato_lordo,
  coalesce(consumato, 0)                                                 as consumato,
  greatest(coalesce(erogato,0) + coalesce(scaduto,0) + coalesce(consumato,0), 0) as erogato_residuo,
  coalesce(comprato,0) + least(coalesce(erogato,0) + coalesce(scaduto,0) + coalesce(consumato,0), 0) as comprato_residuo,
  -- Il saldo totale resta la somma piatta del libro mastro: i due secchi sono
  -- una lettura, non una seconda contabilita'.
  coalesce(erogato,0) + coalesce(scaduto,0) + coalesce(comprato,0) + coalesce(consumato,0) as saldo
from mov;

revoke all on v_credit_bucket from anon, authenticated;

-- I tre piani. La tabella di marcia settimanale e' la verita' operativa: il
-- totale del ciclo e' la sua somma.
insert into billing_plans
  (slug, nome, descrizione, prezzo_mese, ciclo_giorni, crediti_settimane, tetto_ai,
   prova_giorni, max_brand, max_utenti, moduli, funzioni,
   max_modelli_organici, max_modelli_ads, pubblico, attivo, gratuito, sort)
values
  ('piano_a', 'Piano A', 'Lo Studio con il rubinetto piccolo: 30 € di generazione ogni 28 giorni, front-loaded sulla prima settimana.',
   79.90, 28, '{15,5,5,5}', 15, 14, 1, 2, '{studio,clipping}', '{}', 15, 5, true, true, false, 100),
  ('piano_b', 'Piano B', 'Il doppio di generazione e l''autoediting: per chi pubblica ogni settimana.',
   119.90, 28, '{30,10,10,10}', 30, 14, 1, 3, '{studio,clipping}', '{autoediting}', 30, 15, true, true, false, 110),
  ('piano_c', 'Piano C', 'Tutto acceso, con le persone dietro: onboarding, call, assistenza e corsia preferenziale.',
   379.90, 28, '{100,33,33,33}', 100, 14, 3, 10, '{studio,clipping,numeri}',
   '{autoediting,metatracker,onboarding,call_founder,corso,whatsapp,corsia_preferenziale,sconto_agency}',
   100, 50, true, true, false, 120)
on conflict (slug) do update set
  nome = excluded.nome, descrizione = excluded.descrizione,
  prezzo_mese = excluded.prezzo_mese, ciclo_giorni = excluded.ciclo_giorni,
  crediti_settimane = excluded.crediti_settimane, tetto_ai = excluded.tetto_ai,
  moduli = excluded.moduli, funzioni = excluded.funzioni,
  max_modelli_organici = excluded.max_modelli_organici, max_modelli_ads = excluded.max_modelli_ads,
  max_brand = excluded.max_brand, max_utenti = excluded.max_utenti,
  pubblico = excluded.pubblico, attivo = excluded.attivo, sort = excluded.sort,
  updated_at = now();
