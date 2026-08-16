-- I luoghi ricorrenti dello Studio: il «dove» come identità, al pari del «chi».
--
-- Un'ad su due ristoranti ha bisogno che il ristorante 1 resti il ristorante 1
-- in ogni scena: stessa sala, stessi materiali, stessa luce. Come per gli
-- avatar, l'identità sta nelle immagini di riferimento bloccate — non in una
-- descrizione nel prompt, che il modello reinventa a ogni generazione.
--
-- `avatar_id` è il personaggio di casa in quel luogo (il proprietario del
-- ristorante 1): quando una scena ha il luogo ma non un volto esplicito, il
-- volto lo porta il luogo.
--
-- Rollback:
--   alter table studio_scenes drop column luogo_id;
--   drop table studio_luoghi;

create table if not exists studio_luoghi (
  id bigint generated always as identity primary key,
  brand text not null,
  name text not null,
  description text,
  reference_urls text[] not null default '{}',
  avatar_id bigint references studio_avatars(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand, name)
);

alter table studio_luoghi enable row level security;

alter table studio_scenes add column if not exists luogo_id bigint references studio_luoghi(id) on delete set null;
