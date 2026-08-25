-- «Come si gira qui»: le impostazioni di partenza di un brand.
--
-- Misurato su 31 ads reali: il formato è SEMPRE lo stesso (9:16 ovunque), il
-- set manca in 29 progetti su 31, l'ambiente in tutti e 31, il motore
-- immagini in 30. Cioè: quasi ogni impostazione è o sempre uguale o sempre
-- vuota. Chiederle a ogni nuova ad è rumore; lasciarle vuote è il buco della
-- coerenza — e si scopre in montaggio.
--
-- Il preset è il posto dove si decide una volta come si gira in questo brand.
-- Ogni ad nuova parte da qui, e ogni campo resta sovrascrivibile: un default
-- che non si può cambiare non è un default, è una gabbia.
create table if not exists studio_preset (
  brand text primary key references brands(id) on delete cascade,
  style text,
  aspect_ratio text,
  lingua text,
  mercato text,
  avatar_id bigint references studio_avatars(id) on delete set null,
  host_avatar_id bigint references studio_avatars(id) on delete set null,
  voice_id text,
  kie_voice_id text,
  luogo_id bigint references studio_luoghi(id) on delete set null,
  ambiente_id bigint,
  set_url text,
  set_nota text,
  audio_modo text,
  voce_preset text,
  image_model_id bigint references ai_models(id) on delete set null,
  video_model_id bigint references ai_models(id) on delete set null,
  flow text,
  durata_clip integer,
  broll boolean not null default false,
  broll_max integer not null default 4,
  regole text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table studio_preset enable row level security;

comment on table studio_preset is
  'Le impostazioni di partenza di un brand: ogni ad nuova parte da qui, e ogni campo resta sovrascrivibile sulla singola ad.';

-- Rollback: drop table studio_preset;
