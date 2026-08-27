-- Le procedure, seconda parte: chi le ha aperte davvero, e cosa si copia da lì.

-- ── Il registro delle visite ────────────────────────────────────────────
--
-- `kb_letture` dice «l'ho letta» ed è una dichiarazione della persona.
-- Questo dice cosa è successo davvero: chi è entrato, in che pagina, quando,
-- e quanti secondi ci è stato COL DOCUMENTO DAVANTI.
--
-- I secondi contano solo il tempo in cui la scheda è visibile: una scheda
-- aperta in secondo piano per tre ore non è tre ore di lettura, e un numero
-- gonfiato è peggio di nessun numero — perché ci si decide sopra.
create table if not exists kb_visite (
  id         bigserial primary key,
  brand      text not null references brands(id) on delete cascade,
  spazio_id  bigint not null references kb_spazi(id) on delete cascade,
  pagina_id  bigint references kb_pagine(id) on delete set null,
  email      text not null,
  entrato_il timestamptz not null default now(),
  ultimo_il  timestamptz not null default now(),
  -- secondi VISIBILI, non secondi di scheda aperta
  secondi    integer not null default 0,
  -- cosa ha fatto in questa visita: 'letto' | 'segnato' | 'scritto' | 'copiato'
  azioni     text[] not null default '{}',
  ip         text,
  ua         text
);
create index if not exists idx_kb_visite_chi on kb_visite(brand, email, entrato_il desc);
create index if not exists idx_kb_visite_dove on kb_visite(spazio_id, entrato_il desc);

-- ── I template: quello che si copia e si incolla ────────────────────────
--
-- Un recap WhatsApp, un messaggio per il gruppo, un prompt da far incollare
-- al cliente. Sono la parte della procedura che NON si legge: si copia.
--
-- Stanno in una tabella loro e non dentro il corpo della pagina per una
-- ragione pratica: un template si copia con un bottone, si aggiorna senza
-- riscrivere la procedura, e si conta quante volte è stato usato — che è il
-- solo modo di sapere quali servono davvero.
create table if not exists kb_template (
  id          bigserial primary key,
  brand       text not null references brands(id) on delete cascade,
  spazio_id   bigint not null references kb_spazi(id) on delete cascade,
  pagina_id   bigint references kb_pagine(id) on delete cascade,
  nome        text not null,
  -- 'recap' | 'messaggio' | 'prompt' | 'scheda' | 'email'
  tipo        text not null default 'messaggio',
  corpo       text not null default '',
  -- il contorno che rende un prompt usabile: quando si usa, che modello,
  -- cosa allegare, come si riconosce un output buono
  quando      text,
  modello     text,
  allega      text,
  atteso      text,
  ordine      integer not null default 0,
  usato       integer not null default 0,
  creato_il   timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);
create index if not exists idx_kb_template_dove on kb_template(spazio_id, pagina_id, ordine);

alter table kb_visite   enable row level security;
alter table kb_template enable row level security;
revoke all on kb_visite, kb_template from anon, authenticated;

comment on column kb_visite.secondi is
  'Secondi con la scheda VISIBILE: una scheda in secondo piano non è lettura.';

-- Rollback:
--   drop table kb_visite, kb_template;
