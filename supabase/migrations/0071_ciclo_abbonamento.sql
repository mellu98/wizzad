-- Il ciclo di vita dell'abbonamento: disdire, annullare la disdetta, riprendere.
--
-- Lo stato NON diventa una colonna. Si calcola da queste date in
-- `lib/abbonamento.ts`, e il motivo è concreto: uno stato scritto va aggiornato
-- da qualcuno alla mezzanotte giusta, e se quel qualcuno non gira — la cosa
-- più facile del mondo — un cliente resta «attivo» un mese dopo aver smesso di
-- pagare, oppure viene chiuso il giorno prima di un rinnovo riuscito.
--
-- Le date sono fatti («ha disdetto il 3 marzo»), lo stato è una conseguenza.
-- Un fatto non scade, una conseguenza sì.
--
-- Rollback:
--   alter table accounts drop column disdetta_il, drop column disdetta_motivo,
--                        drop column attivo_fino_al, drop column piano_prossimo,
--                        drop column chiuso_il;

-- Quando ha chiesto di non rinnovare, e perché. Il motivo non è burocrazia:
-- è l'unico dato che dice se stai perdendo clienti per il prezzo, per una
-- funzione che manca o perché hanno chiuso bottega.
alter table accounts add column if not exists disdetta_il     date;
alter table accounts add column if not exists disdetta_motivo text;

-- Fino a quando resta l'accesso: il periodo è già pagato, e toglierlo il
-- giorno della disdetta sarebbe tenersi i soldi di giorni non erogati.
alter table accounts add column if not exists attivo_fino_al  date;

-- Il piano che partirà al rinnovo. Serve per le discese: salire si fa subito,
-- scendere al rinnovo, perché il periodo in corso è già stato pagato al
-- prezzo di prima.
alter table accounts add column if not exists piano_prossimo  text;

-- Quando si è chiuso davvero. Vale come storico: un cliente che torna dopo sei
-- mesi non è un cliente nuovo, e senza questa data non si distingue.
alter table accounts add column if not exists chiuso_il       date;

create index if not exists idx_accounts_disdetta on accounts (disdetta_il)
  where disdetta_il is not null;

comment on column accounts.attivo_fino_al is
  'Fine del periodo gia'' pagato. Con disdetta_il valorizzato, l''accesso dura fino a qui.';
comment on column accounts.piano_prossimo is
  'Piano che parte al prossimo rinnovo (discese di piano). null = resta quello attuale.';
