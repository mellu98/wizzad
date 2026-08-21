-- La voce vera dell'utente: cloni, consenso, e audio riusabile.
--
-- Il motivo per cui questa tabella esiste è uno solo: una voce sintetica che
-- non somiglia alla persona rende il video impubblicabile, e per un personal
-- brand quella voce È il prodotto. Il clone non è un'impostazione: è un
-- oggetto con uno stato (in coda, in addestramento, pronto, fallito), un
-- consenso datato e dei campioni di cui si conserva l'impronta.
--
-- Due tabelle, due mestieri diversi:
--
--   `voice_clones` — di chi è la voce e a che punto è. Il CONSENSO ha una
--   data e un indirizzo perché clonare la voce di una persona senza il suo
--   permesso è un problema legale prima che tecnico, e «l'utente ha spuntato
--   una casella» va dimostrato, non ricordato. `sample_checksum` dice quali
--   file l'hanno addestrata: senza, «rifallo con gli stessi campioni» è una
--   frase senza contenuto.
--
--   `audio_assets` — ogni parlato prodotto, con la CHIAVE che lo rende
--   riusabile: hash(testo + voce + parametri). Rigenerare una scena il cui
--   testo non è cambiato non deve ricomprare l'audio dal fornitore, ed è la
--   differenza fra iterare sul parlato e non permetterselo.
--
-- Il tenant resta il BRAND, come ovunque; `utente` dice chi ha dato il
-- consenso — una persona, non un workspace.
--
-- Rollback: drop table audio_assets, voice_clones;

create table if not exists voice_clones (
  id                  bigserial primary key,
  brand               text not null references brands(id) on delete cascade,
  utente              text not null,
  provider            text not null default 'elevenlabs',
  provider_voice_id   text,
  nome                text not null,
  status              text not null default 'in_coda'
                      check (status in ('in_coda','in_addestramento','pronto','fallito')),
  errore              text,
  sample_duration_sec integer not null default 0,
  sample_checksum     text[],
  -- Il consenso, dimostrabile: quando e da dove.
  consent_at          timestamptz,
  consent_ip          text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists idx_voice_clones_brand on voice_clones (brand, status);

create table if not exists audio_assets (
  id             bigserial primary key,
  brand          text not null references brands(id) on delete cascade,
  project_id     bigint references studio_projects(id) on delete cascade,
  scene_id       bigint references studio_scenes(id) on delete cascade,
  -- come è stato prodotto: clone (TTS con la voce dell'utente), reale
  -- (registrato davvero e allineato), muto (nessun parlato)
  mode           text not null default 'clone' check (mode in ('clone','reale','muto')),
  voice_clone_id bigint references voice_clones(id) on delete set null,
  voice_id       text,
  text_hash      text not null,
  params_json    jsonb,
  storage_url    text not null,
  duration_ms    integer,
  cost_eur       numeric(10,4),
  -- i tempi parola per parola, quando ci sono: servono all'allineamento
  parole         jsonb,
  created_at     timestamptz not null default now()
);

-- La chiave del riuso. Unica per brand: due clienti che scrivono la stessa
-- frase con la stessa voce sono comunque due file diversi — un audio non
-- attraversa il confine fra tenant nemmeno per risparmiare.
create unique index if not exists uq_audio_assets_hash
  on audio_assets (brand, text_hash);
create index if not exists idx_audio_assets_scena on audio_assets (brand, scene_id);

alter table voice_clones enable row level security;
alter table audio_assets enable row level security;
