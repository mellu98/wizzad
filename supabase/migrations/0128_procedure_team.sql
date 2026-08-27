-- Le procedure del team: una knowledge base a spazi, condivisibile per email.
--
-- Non è «documentazione delle ads»: è il posto dove sta come si lavora — le
-- procedure di un reparto, l'onboarding di chi entra, un percorso di
-- formazione. La logica è quella di uno spazio condiviso diviso in sezioni:
-- ogni SPAZIO è un gruppo (Ads, Customer care, Formazione…), e dentro le
-- pagine si annidano come in un indice.
--
-- Il punto che lo rende diverso da una cartella di file è il confine: un
-- accesso si dà a uno SPAZIO, non alla piattaforma. Chi entra come ospite
-- vede quello e nient'altro — non il P&L, non lo Studio, non gli altri spazi.
--
-- Nota sulla RLS: qui vale la regola già scritta per tutto il progetto — il
-- confine lo fa l'APPLICAZIONE, perché ogni lettura passa dal server con la
-- chiave di servizio e `anon`/`authenticated` non hanno permessi su niente.
-- La RLS resta accesa come seconda rete, non come primo muro.

create table if not exists kb_spazi (
  id          bigserial primary key,
  brand       text not null references brands(id) on delete cascade,
  nome        text not null,
  slug        text not null,
  descrizione text,
  icona       text,
  ordine      integer not null default 0,
  -- Un percorso si LEGGE IN ORDINE e si completa; un manuale si consulta.
  -- La differenza cambia cosa mostrare: la percentuale letta ha senso su un
  -- percorso, su un manuale è un numero che non vuol dire niente.
  percorso    boolean not null default false,
  creato_il   timestamptz not null default now()
);
create unique index if not exists idx_kb_spazi_slug on kb_spazi(brand, slug);

create table if not exists kb_pagine (
  id          bigserial primary key,
  brand       text not null references brands(id) on delete cascade,
  spazio_id   bigint not null references kb_spazi(id) on delete cascade,
  -- L'annidamento: una pagina può stare dentro un'altra, come in un indice.
  parent_id   bigint references kb_pagine(id) on delete cascade,
  titolo      text not null,
  slug        text not null,
  corpo       text not null default '',
  ordine      integer not null default 0,
  -- Una bozza non è una procedura: chi legge deve vedere solo ciò che vale.
  pubblicata  boolean not null default true,
  creato_il   timestamptz not null default now(),
  aggiornato_il timestamptz not null default now(),
  aggiornato_da text
);
create unique index if not exists idx_kb_pagine_slug on kb_pagine(spazio_id, slug);
create index if not exists idx_kb_pagine_albero on kb_pagine(spazio_id, parent_id, ordine);

-- Chi entra, e in cosa. L'accesso è allo SPAZIO: è l'unità che si condivide.
create table if not exists kb_accessi (
  id            bigserial primary key,
  brand         text not null references brands(id) on delete cascade,
  spazio_id     bigint not null references kb_spazi(id) on delete cascade,
  email         text not null,
  -- `lettore` legge, `redattore` scrive dentro quello spazio. Nessuno dei due
  -- vede il resto della piattaforma.
  ruolo         text not null default 'lettore' check (ruolo in ('lettore', 'redattore')),
  nota          text,
  invitato_il   timestamptz not null default now(),
  invitato_da   text
);
-- La stessa persona una volta sola per spazio: due righe sarebbero due
-- permessi da confrontare fra loro, e prima o poi divergono.
create unique index if not exists idx_kb_accessi_uno on kb_accessi(spazio_id, lower(email));

-- Chi ha letto cosa. Non è sorveglianza: è l'unica cosa che rende un percorso
-- di formazione diverso da una cartella di documenti — sapere a che punto è
-- una persona, e sapere se una procedura nuova l'ha vista qualcuno.
create table if not exists kb_letture (
  id         bigserial primary key,
  brand      text not null references brands(id) on delete cascade,
  pagina_id  bigint not null references kb_pagine(id) on delete cascade,
  email      text not null,
  letto_il   timestamptz not null default now()
);
create unique index if not exists idx_kb_letture_una on kb_letture(pagina_id, lower(email));

alter table kb_spazi    enable row level security;
alter table kb_pagine   enable row level security;
alter table kb_accessi  enable row level security;
alter table kb_letture  enable row level security;
revoke all on kb_spazi, kb_pagine, kb_accessi, kb_letture from anon, authenticated;

comment on table kb_accessi is
  'Un accesso si dà a uno SPAZIO, non alla piattaforma: chi entra da qui vede quello e nient''altro.';
comment on table kb_letture is
  'Chi ha letto cosa: è ciò che rende un percorso di formazione diverso da una cartella di documenti.';

-- Rollback:
--   drop table kb_letture, kb_accessi, kb_pagine, kb_spazi;
