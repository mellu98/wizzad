-- La scheda come la tiene un montatore: le colonne del foglio del CEO.
--
-- La prima versione della libreria (0158) è nata per il b-roll di una VSL, e
-- lì il filtro che conta è «qualcuno parla?» — una clip parlata è materiale
-- da escludere. Ma il pezzo più prezioso di un archivio è l'opposto: un
-- talking head di un creator, o un parlato fatto con HeyGen, dove la battuta
-- NON è un difetto — è il contenuto, ed è la cosa con cui lo ritrovi.
--
-- Quello che si aggiunge qui non è metadato in più per completezza: è ciò per
-- cui si apre un archivio. «Chi appare», «di cosa parla» e «cosa dice» sono
-- le tre domande con cui si cerca un pezzo di girato, e nessuna delle tre
-- aveva un posto.

alter table studio_assets
  -- Che tipo di pezzo è. Deciso da chi carica, non dedotto: un talking head e
  -- un b-roll si distinguono guardandoli, non leggendo il file.
  add column if not exists tipologia text,
  -- Quando è stato GIRATO, che non è quando è entrato qui. Un video di un
  -- creator ricevuto oggi può essere di tre mesi fa, e in un archivio la
  -- differenza decide cosa è ancora spendibile: `created_at` resta la data
  -- d'ingresso, questa è la data della ripresa.
  add column if not exists girata_il date,
  -- Dove: casa, cucina, esterno, studio. Testo libero perché un luogo è del
  -- brand, non di un catalogo: «il bagno di Gaia» non sta in nessuna lista.
  add column if not exists luogo text,
  -- Chi appare. In un archivio di talking head è il primo filtro: si cerca
  -- «tutte le clip di Gaia», non «tutte le clip da 6 secondi».
  add column if not exists soggetto text,
  -- L'angolo di comunicazione: «alito fresco in pochi secondi». È la ragione
  -- per cui quella clip esiste, e l'unica cosa che la rende riusabile in
  -- un'altra ad — il resto è materiale, questo è il perché.
  add column if not exists angolo text,
  -- COSA DICE, parola per parola.
  --
  -- Su un parlato è il campo più importante dell'intera scheda: si cerca per
  -- quello che si sente. Non si scrive a mano e non si indovina — si
  -- trascrive dal file (Scribe), perché una battuta ricordata a memoria è
  -- un'altra battuta, e un archivio che cita male non si può montare.
  add column if not exists copione text,
  -- Com'è il file: grezzo appena uscito, già montato, pronto a pubblicare.
  add column if not exists qualita text,
  -- Dove sta nel flusso di lavoro. `scartata` NON cancella niente: un pezzo
  -- scartato è storia, e sapere che è stato provato vale quanto averlo.
  add column if not exists stato text;

alter table studio_assets drop constraint if exists studio_assets_qualita_chk;
alter table studio_assets add constraint studio_assets_qualita_chk
  check (qualita is null or qualita in ('grezza', 'montata', 'pronta'));

alter table studio_assets drop constraint if exists studio_assets_stato_chk;
alter table studio_assets add constraint studio_assets_stato_chk
  check (stato is null or stato in ('da_usare', 'in_uso', 'usata', 'scartata'));

-- La tipologia NON ha un vincolo in tabella, ed è una scelta: il catalogo sta
-- in `lib/studio/libreria.ts` e cresce ogni volta che il CEO gira un formato
-- nuovo. Un check qui obbligherebbe una migration per aggiungere una parola,
-- e una regola che costa un deploy è una regola che si aggira scrivendo il
-- valore sbagliato in un campo libero.

-- Si cerca per chi appare e per che tipo di pezzo è: sono i due filtri di
-- un archivio, e senza indice ognuno è una scansione di tutta la libreria.
create index if not exists studio_assets_soggetto_idx
  on studio_assets (brand, soggetto) where soggetto is not null;
create index if not exists studio_assets_tipologia_idx
  on studio_assets (brand, tipologia) where tipologia is not null;
