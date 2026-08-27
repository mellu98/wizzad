-- Il delivery: il percorso, gli studenti, i coach, e quanto gli si deve.
--
-- Il modello viene dal manuale del coach, non è stato inventato qui: tre
-- fasi, undici procedure, due gate call con criteri numerici. Le procedure
-- sono già pagine di `kb_pagine` — qui si aggiunge quello che una pagina non
-- è: dove sta ogni studente lungo quel percorso, chi lo segue, e cosa
-- matura in compenso.
--
-- Regola ferma, la stessa del P&L: **nessun compenso viene scritto in
-- tabella**. Si calcola dalle azioni registrate e dal contratto in vigore
-- quel mese. Un compenso scritto è un compenso che smette di essere vero al
-- primo ritocco del contratto, e su soldi di una persona vuol dire doverglieli
-- o rubarglieli.

-- ── La mappa del percorso ───────────────────────────────────────────────
create table if not exists del_tappe (
  id          bigserial primary key,
  brand       text not null references brands(id) on delete cascade,
  -- '0'..'10', 'gate_a', 'gate_b': è il codice usato nel manuale
  codice      text not null,
  nome        text not null,
  fase        text not null default 'A' check (fase in ('A', 'B', 'C')),
  settimana_da integer,
  settimana_a  integer,
  -- 'call' una sessione, 'loop' si ripete, 'gate' un checkpoint,
  -- 'asincrona' non ha una call sua
  tipo        text not null default 'call' check (tipo in ('call', 'loop', 'gate', 'asincrona')),
  -- 'consolidata' | 'in evoluzione' | 'da scrivere'
  maturita    text not null default 'consolidata',
  durata_min  integer,
  -- la procedura scritta: è una pagina della knowledge base
  pagina_id   bigint references kb_pagine(id) on delete set null,
  criteri     text,
  ordine      integer not null default 0
);
create unique index if not exists idx_del_tappe_codice on del_tappe(brand, codice);

-- ── I coach ─────────────────────────────────────────────────────────────
create table if not exists del_coach (
  id          bigserial primary key,
  brand       text not null references brands(id) on delete cascade,
  nome        text not null,
  email       text not null,
  telefono    text,
  -- 'in formazione' → 'affiancato' → 'autonomo' → 'senior': è il percorso
  -- dei primi 30 giorni descritto nel manuale
  livello     text not null default 'in formazione',
  stato       text not null default 'attivo' check (stato in ('attivo', 'in pausa', 'uscito')),
  iniziato_il date,
  uscito_il   date,
  note        text,
  creato_il   timestamptz not null default now()
);
create unique index if not exists idx_del_coach_email on del_coach(brand, lower(email));

-- ── Il contratto, versionato ────────────────────────────────────────────
--
-- Stessa forma di `cost_rules` e `listino_fornitori`, per la stessa ragione:
-- il compenso si RICALCOLA dalle azioni, quindi il prezzo di quelle azioni
-- deve avere una data. Con un solo numero, il giorno in cui si rinegozia un
-- contratto cambia anche quanto si doveva a marzo.
create table if not exists del_contratti (
  id                bigserial primary key,
  brand             text not null references brands(id) on delete cascade,
  coach_id          bigint not null references del_coach(id) on delete cascade,
  valid_from        date not null,
  valid_to          date,
  fisso_mensile     numeric not null default 0,
  per_call          numeric not null default 0,
  per_studente_mese numeric not null default 0,
  bonus_gate        numeric not null default 0,
  bonus_completamento numeric not null default 0,
  nota              text,
  creato_il         timestamptz not null default now()
);
create index if not exists idx_del_contratti_coach on del_contratti(coach_id, valid_from desc);

-- ── Gli studenti ────────────────────────────────────────────────────────
create table if not exists del_studenti (
  id          bigserial primary key,
  brand       text not null references brands(id) on delete cascade,
  nome        text not null,
  email       text,
  whatsapp    text,
  -- il pacchetto comprato: cambia cosa esegue il cliente e cosa il team
  pacchetto   text not null default '6k_in_60',
  -- 'dtc' è il profilo per cui le undici procedure valgono; 'servizio' è
  -- l'artigiano/consulente per cui reggono solo in parte. Va riconosciuto
  -- all'onboarding, non alla quarta call.
  profilo     text not null default 'dtc' check (profilo in ('dtc', 'servizio')),
  coach_id    bigint references del_coach(id) on delete set null,
  iniziato_il date,
  scade_il    date,
  stato       text not null default 'attivo' check (stato in ('attivo', 'in pausa', 'finito', 'perso')),
  note        text,
  creato_il   timestamptz not null default now()
);
create index if not exists idx_del_studenti_coach on del_studenti(brand, coach_id, stato);

-- ── Le call ─────────────────────────────────────────────────────────────
--
-- È la riga che fa maturare il compenso, quindi porta dentro tutto ciò che
-- serve a giustificarlo: quale tappa, quanto è durata, com'è andata.
create table if not exists del_call (
  id           bigserial primary key,
  brand        text not null references brands(id) on delete cascade,
  studente_id  bigint not null references del_studenti(id) on delete cascade,
  coach_id     bigint references del_coach(id) on delete set null,
  tappa_id     bigint references del_tappe(id) on delete set null,
  quando       timestamptz not null,
  durata_min   integer,
  stato        text not null default 'programmata'
               check (stato in ('programmata', 'fatta', 'saltata', 'annullata')),
  -- 'passata' | 'non passata' | null: vale sulle gate call
  gate_esito   text check (gate_esito in ('passata', 'non passata')),
  registrazione text,
  recap_inviato boolean not null default false,
  note         text,
  creato_il    timestamptz not null default now()
);
create index if not exists idx_del_call_studente on del_call(brand, studente_id, quando);
create index if not exists idx_del_call_coach on del_call(brand, coach_id, quando);

-- ── Quello che è stato pagato davvero ───────────────────────────────────
--
-- Il DOVUTO si calcola (vista). Il PAGATO è un fatto e va scritto: la
-- differenza fra i due è l'unico numero che serve a fine mese.
create table if not exists del_pagamenti (
  id         bigserial primary key,
  brand      text not null references brands(id) on delete cascade,
  coach_id   bigint not null references del_coach(id) on delete cascade,
  -- il mese a cui si riferisce, sempre il giorno 1
  mese       date not null,
  importo    numeric not null,
  pagato_il  date,
  nota       text,
  creato_il  timestamptz not null default now()
);
create index if not exists idx_del_pagamenti_coach on del_pagamenti(brand, coach_id, mese);

-- ── Le trascrizioni delle call, e cosa ne esce ──────────────────────────
--
-- Il manuale non è nato a tavolino: è stato ricostruito da trascrizioni di
-- call vere. Questa tabella tiene quel materiale e la LETTURA che ne è stata
-- fatta — a che punto del percorso sta la call, cosa dice di nuovo, dove
-- contraddice quello che c'è scritto.
create table if not exists del_trascrizioni (
  id          bigserial primary key,
  brand       text not null references brands(id) on delete cascade,
  call_id     bigint references del_call(id) on delete set null,
  studente_id bigint references del_studenti(id) on delete set null,
  coach_id    bigint references del_coach(id) on delete set null,
  titolo      text,
  quando      date,
  testo       text not null,
  stato       text not null default 'da_leggere'
              check (stato in ('da_leggere', 'letta', 'integrata', 'scartata')),
  -- l'output della lettura AI: tappa riconosciuta, novità, allarmi, lezioni
  -- da registrare. Resta jsonb perché è una LETTURA, non un fatto: si
  -- rilegge, e la vecchia lettura non è più vera della nuova.
  lettura     jsonb,
  letto_il    timestamptz,
  creato_il   timestamptz not null default now()
);
create index if not exists idx_del_trascrizioni_stato on del_trascrizioni(brand, stato, creato_il desc);

-- ── Il registro delle integrazioni ──────────────────────────────────────
--
-- Ogni modifica al manuale lascia una riga. Serve a sapere da dove viene una
-- regola quando, fra sei mesi, qualcuno si chiede perché è scritta così.
--
-- Una proposta NON si applica da sola: `stato` parte da 'proposta'. Un
-- manuale che si riscrive da solo è un manuale di cui nessuno risponde.
create table if not exists del_integrazioni (
  id            bigserial primary key,
  brand         text not null references brands(id) on delete cascade,
  trascrizione_id bigint references del_trascrizioni(id) on delete set null,
  fonte         text not null,
  -- le tappe toccate, per codice
  tappe         text[] not null default '{}',
  tipo          text not null default 'AGGIUNTA'
                check (tipo in ('AGGIUNTA', 'PRECISAZIONE', 'VARIANTE', 'CONFLITTO')),
  cosa          text not null,
  -- il testo proposto, pronto da incollare nella procedura
  proposta      text,
  stato         text not null default 'proposta'
                check (stato in ('proposta', 'applicata', 'rifiutata')),
  deciso_da     text,
  deciso_il     timestamptz,
  creato_il     timestamptz not null default now()
);
create index if not exists idx_del_integrazioni_stato on del_integrazioni(brand, stato, creato_il desc);

alter table del_tappe        enable row level security;
alter table del_coach        enable row level security;
alter table del_contratti    enable row level security;
alter table del_studenti     enable row level security;
alter table del_call         enable row level security;
alter table del_pagamenti    enable row level security;
alter table del_trascrizioni enable row level security;
alter table del_integrazioni enable row level security;
revoke all on del_tappe, del_coach, del_contratti, del_studenti, del_call,
              del_pagamenti, del_trascrizioni, del_integrazioni
         from anon, authenticated;

comment on table del_contratti is
  'Versionato come cost_rules: il compenso si ricalcola, quindi il prezzo delle azioni ha una data.';
comment on table del_integrazioni is
  'Una proposta non si applica da sola: un manuale che si riscrive da solo è un manuale di cui nessuno risponde.';

-- Rollback:
--   drop table del_integrazioni, del_trascrizioni, del_pagamenti, del_call,
--              del_studenti, del_contratti, del_coach, del_tappe;
