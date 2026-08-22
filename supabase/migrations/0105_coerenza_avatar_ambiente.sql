-- La coerenza di una serie: l'avatar smette di essere un sacco di foto e
-- diventa un'entità con una carta d'identità, un seme e una versione; accanto
-- nasce l'AMBIENTE, cioè la combinazione salvata di vestiti + luogo + luce +
-- inquadratura che tiene insieme venti clip.
--
-- Il luogo esisteva già (studio_luoghi): l'ambiente lo REFERENZIA invece di
-- duplicarlo, perché lo stesso salotto serve a più combinazioni di vestiti.
--
-- Applicazione:  supabase db push   (oppure incolla in SQL editor)
-- Rollback:      drop table studio_ambienti;
--                alter table studio_avatars drop column carta, drop column provider_params,
--                  drop column versione, drop column parent_avatar_id, drop column usato_dal;
--                alter table studio_projects drop column ambiente_id, drop column avatar_versione;
--                alter table studio_scenes drop column ambiente_id;
--                alter table studio_jobs drop column seed_usato, drop column prompt_finale,
--                  drop column riferimenti;

-- 1 · L'avatar come entità -----------------------------------------------
alter table studio_avatars
  add column if not exists carta jsonb,
  add column if not exists provider_params jsonb not null default '{}'::jsonb,
  add column if not exists versione int not null default 1,
  add column if not exists parent_avatar_id bigint references studio_avatars(id) on delete set null,
  -- quando è stato usato la prima volta: da lì i riferimenti sono congelati e
  -- un cambio produce una VERSIONE NUOVA, così i progetti già fatti restano coerenti
  add column if not exists usato_dal timestamptz;

comment on column studio_avatars.carta is
  'Carta d''identità strutturata: eta, corporatura, capelli, tratti, incarnato, occhiali, base. Va ripetuta a ogni generazione — il modello non ricorda niente fra una chiamata e l''altra.';
comment on column studio_avatars.versione is
  'Cambiare le foto di riferimento di un avatar già usato crea una versione nuova, non sovrascrive: i progetti esistenti continuano a puntare alla loro.';

create index if not exists idx_avatars_parent on studio_avatars(parent_avatar_id) where parent_avatar_id is not null;

-- 2 · L'ambiente: vestiti + luogo + luce + inquadratura -------------------
create table if not exists studio_ambienti (
  id            bigserial primary key,
  brand         text not null,
  name          text not null,
  luogo_id      bigint references studio_luoghi(id) on delete set null,
  avatar_id     bigint references studio_avatars(id) on delete cascade,
  outfit        text,
  luce          text,
  inquadratura  text,
  -- foto dell'outfit e del contesto: quello che il modello deve COPIARE,
  -- non immaginare da una descrizione
  reference_urls text[] not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table studio_ambienti is
  'Una combinazione salvata di vestiti, luogo, luce e inquadratura. Serve perché cambiarne UNO solo fra due clip si vede, e sono i quattro che si dimenticano.';

create index if not exists idx_ambienti_brand on studio_ambienti(brand);
create index if not exists idx_ambienti_avatar on studio_ambienti(avatar_id) where avatar_id is not null;

-- 3 · Chi usa quale ambiente ---------------------------------------------
alter table studio_projects
  add column if not exists ambiente_id bigint references studio_ambienti(id) on delete set null,
  -- il progetto PUNTA a una versione dell'avatar: rigenerare una scena dopo
  -- trenta giorni deve dare lo stesso volto delle altre scene
  add column if not exists avatar_versione int;

alter table studio_scenes
  add column if not exists ambiente_id bigint references studio_ambienti(id) on delete set null;

-- 4 · Il registro di ogni generazione ------------------------------------
-- Serve a debuggare la deriva senza indovinare: che seme, che prompt, quali
-- immagini sono state davvero allegate e con che etichetta.
alter table studio_jobs
  add column if not exists seed_usato text,
  add column if not exists prompt_finale text,
  add column if not exists riferimenti jsonb;

comment on column studio_jobs.riferimenti is
  'Le immagini effettivamente allegate, con ruolo ed etichetta, nell''ordine in cui sono andate al modello.';

-- 5 · RLS: come tutto il resto, nessun permesso a anon/authenticated ------
alter table studio_ambienti enable row level security;
revoke all on studio_ambienti from anon, authenticated;
