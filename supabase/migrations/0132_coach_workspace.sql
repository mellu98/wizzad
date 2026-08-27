-- Il posto di lavoro del coach.
--
-- Fin qui il delivery era la plancia di chi gestisce. Questo è l'altro lato:
-- un coach entra, vede SOLO i suoi studenti, sa cosa fare alla prossima call
-- e carica il link Fathom quando l'ha fatta. Niente altro del software.
--
-- Tre cose che il modello di prima non teneva, e sono le tre che il CEO
-- controlla davvero:
--
-- 1. **quante call ha comprato** una persona, e quante ne restano. Non è una
--    proprietà del percorso: è una proprietà del contratto, e cambia per
--    pacchetto («Start» ne ha tre, «60gg» dodici, «Brand ITA» illimitate);
-- 2. **a che stadio è** il brand del cliente — ricerca prodotto, sito, UGC,
--    test ads, attesa stock. È più grosso della singola procedura, ed è la
--    colonna che si guarda per sapere se un percorso avanza;
-- 3. **la roba del cliente**: sito, store, cartella, gruppo. Un coach nuovo
--    che eredita uno studente deve trovarla, non chiederla.

-- ── I pacchetti ─────────────────────────────────────────────────────────
--
-- In tabella e non nel codice, per la stessa ragione di `billing_plans`:
-- cambiare quante call include un pacchetto non deve essere un deploy.
create table if not exists del_pacchetti (
  id            bigserial primary key,
  brand         text not null references brands(id) on delete cascade,
  codice        text not null,
  nome          text not null,
  -- La linea di servizio: mentorship (esegue il cliente), agency (si lavora
  -- insieme), done4you (esegue il team). Cambia cosa il coach verifica.
  linea         text not null default 'mentorship',
  -- `null` significa ILLIMITATE, non zero. Sono due risposte diverse: zero
  -- vuol dire «finite», null vuol dire «non si contano».
  call_incluse  integer,
  durata_giorni integer,
  attivo        boolean not null default true,
  nota          text,
  ordine        integer not null default 0
);
create unique index if not exists idx_del_pacchetti_codice on del_pacchetti(brand, codice);

-- ── Gli stadi del brand ─────────────────────────────────────────────────
--
-- «Step Attuale» nel foglio dei clienti: dove sta il BRAND, non a che
-- procedura è arrivata la consulenza. Un cliente può essere fermo in «attesa
-- stock» e avere comunque una call di review: le due cose non coincidono, e
-- confonderle è come si finisce per credere che un percorso avanzi.
create table if not exists del_stadi (
  id      bigserial primary key,
  brand   text not null references brands(id) on delete cascade,
  codice  text not null,
  nome    text not null,
  -- 'corso' avanza, 'fermo' è una pausa dichiarata, 'chiuso' è terminale
  genere  text not null default 'corso' check (genere in ('corso', 'fermo', 'chiuso')),
  ordine  integer not null default 0
);
create unique index if not exists idx_del_stadi_codice on del_stadi(brand, codice);

-- ── Lo studente, completo ───────────────────────────────────────────────
alter table del_studenti add column if not exists consulenze_acquistate integer;
alter table del_studenti add column if not exists stadio      text;
alter table del_studenti add column if not exists sito_url    text;
alter table del_studenti add column if not exists store_url   text;
alter table del_studenti add column if not exists drive_url   text;
alter table del_studenti add column if not exists gruppo_url  text;
alter table del_studenti add column if not exists skool_url   text;

comment on column del_studenti.consulenze_acquistate is
  'Quante ne ha comprate. NULL = illimitate dal pacchetto: zero significherebbe «finite».';

-- ── La call, con la prova che è stata fatta ─────────────────────────────
alter table del_call add column if not exists fathom_url text;
-- L'esito della verifica sulla trascrizione: cosa la procedura chiedeva e
-- cosa è successo davvero. Resta jsonb perché è una LETTURA, non un fatto —
-- rileggendola la vecchia non diventa falsa, diventa vecchia.
alter table del_call add column if not exists verifica jsonb;
alter table del_call add column if not exists verificata_il timestamptz;
-- Chi ha caricato la call: un coach carica la propria, e resta scritto.
alter table del_call add column if not exists caricata_da text;

-- ── Il posto del coach ──────────────────────────────────────────────────
--
-- L'accesso è una colonna sul coach e non un ruolo indovinato: si accende e
-- si spegne dalla plancia, e finché è spento la persona esiste in anagrafica
-- ma non entra. Il ruolo `coach` in `account_members` è la porta; questa è
-- l'interruttore, e servono entrambi.
alter table del_coach add column if not exists accesso boolean not null default false;
alter table del_coach add column if not exists ultimo_accesso timestamptz;

alter table del_pacchetti enable row level security;
alter table del_stadi     enable row level security;
revoke all on del_pacchetti, del_stadi from anon, authenticated;

comment on table del_pacchetti is
  'Quante call include un pacchetto: in tabella, perché cambiarlo non deve essere un deploy.';
comment on column del_pacchetti.call_incluse is
  'NULL = illimitate. Zero vuol dire «finite», e sono due risposte diverse.';

-- Rollback:
--   drop table del_stadi, del_pacchetti;
--   alter table del_coach drop column accesso, drop column ultimo_accesso;
--   alter table del_call drop column fathom_url, drop column verifica,
--                        drop column verificata_il, drop column caricata_da;
--   alter table del_studenti drop column consulenze_acquistate, drop column stadio,
--     drop column sito_url, drop column store_url, drop column drive_url,
--     drop column gruppo_url, drop column skool_url;
