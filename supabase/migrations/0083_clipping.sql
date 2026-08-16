-- Il Clipping: il quarto ramo dell'app, accanto a numeri, Track'em e Studio.
--
-- Lo Studio FABBRICA video dal nulla; il Clipping TAGLIA video che esistono
-- già: un long-form diventa dieci verticali con sottotitoli, e gli account
-- che si vogliono studiare vengono misurati nel tempo.
--
-- Due metà, e la separazione è il punto:
--
--   1. i PROGETTI (clip_projects → clip_moments): la sorgente si trascrive
--      UNA volta con i tempi parola per parola, e da quella trascrizione
--      escono i momenti. Il transcript sta sul progetto perché è caro e vale
--      per tutti i tagli; i momenti sono righe leggere che ci puntano dentro.
--
--   2. gli ACCOUNT seguiti (clip_accounts → clip_snapshots, clip_posts): una
--      fotografia per rilevazione, mai un contatore aggiornato in tabella.
--      Un «follower: 12.400» sovrascritto ogni sei ore non è un dato, è
--      l'ultimo dato: la crescita si legge solo se le fotografie restano.
--
-- Rollback:
--   drop table clip_posts; drop table clip_snapshots; drop table clip_accounts;
--   drop table clip_moments; drop table clip_projects;

create table if not exists clip_projects (
  id bigint generated always as identity primary key,
  brand text not null,
  name text not null,
  -- La sorgente: un file caricato nello storage o un URL scaricato.
  source_url text,
  source_kind text not null default 'upload',   -- upload | youtube | tiktok
  durata_s numeric,
  lingua text,
  -- I tempi parola per parola della trascrizione (ElevenLabs Scribe):
  -- [{testo, da, a}]. È il dato che rende esatti sia i tagli sia i
  -- sottotitoli, e si paga una volta sola per sorgente.
  parole jsonb not null default '[]'::jsonb,
  transcript text,
  status text not null default 'nuovo',         -- nuovo | trascritto | analizzato
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists clip_moments (
  id bigint generated always as identity primary key,
  brand text not null,
  project_id bigint not null references clip_projects(id) on delete cascade,
  idx integer not null default 1,
  -- Dove sta il taglio dentro la sorgente, in secondi.
  da numeric not null,
  a numeric not null,
  titolo text,
  hook text,
  perche text,
  -- Quanto promette, 0–100: è un giudizio dichiarato del modello, non una
  -- misura. Serve a ordinare la lista, non a decidere da solo.
  punteggio integer,
  stato text not null default 'proposto',       -- proposto | approvato | scartato
  template text,
  sottotitoli jsonb,
  export_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists clip_moments_project on clip_moments(project_id, idx);

create table if not exists clip_accounts (
  id bigint generated always as identity primary key,
  brand text not null,
  piattaforma text not null,                    -- instagram | youtube | tiktok
  handle text not null,
  nome text,
  ogni_ore integer not null default 24,
  attivo boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand, piattaforma, handle)
);

create table if not exists clip_snapshots (
  id bigint generated always as identity primary key,
  brand text not null,
  account_id bigint not null references clip_accounts(id) on delete cascade,
  rilevato_il timestamptz not null default now(),
  follower bigint,
  post_totali bigint,
  like_totali bigint,
  commenti_totali bigint,
  -- Come è arrivato il numero: una rilevazione a mano e una da API non
  -- valgono uguale, e chi legge il grafico deve saperlo.
  fonte text not null default 'manuale',        -- manuale | youtube_api | csv
  created_at timestamptz not null default now()
);

create index if not exists clip_snapshots_account on clip_snapshots(account_id, rilevato_il desc);

create table if not exists clip_posts (
  id bigint generated always as identity primary key,
  brand text not null,
  account_id bigint not null references clip_accounts(id) on delete cascade,
  -- La chiave naturale della piattaforma: l'ingestione è idempotente su
  -- (account, post_ref), come ogni altra ingestione del sistema.
  post_ref text not null,
  url text,
  titolo text,
  pubblicato_il timestamptz,
  views bigint,
  likes bigint,
  commenti bigint,
  fonte text not null default 'manuale',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, post_ref)
);

alter table clip_projects enable row level security;
alter table clip_moments enable row level security;
alter table clip_accounts enable row level security;
alter table clip_snapshots enable row level security;
alter table clip_posts enable row level security;
