-- I MODELLI da risviluppare: card con un video di riferimento, curate a mano.
--
-- I framework in lib/studio/flows.ts sono strutture astratte: dicono in che
-- ordine le informazioni devono arrivare. Un modello è la cosa che manca
-- prima — un video vero che ha funzionato, competitor o nostro — da cui si
-- parte per rifarlo col proprio prodotto.
--
-- Il flow resta il motore: il modello ci si appoggia. Un modello senza flow è
-- comunque utile (il video c'è), un flow senza modello resta usabile da solo.
--
-- brand NULL = riga di piattaforma, curata dal superadmin e valida per tutti.
-- brand valorizzato = modello del singolo cliente. È lo stesso impianto di
-- studio_styles, non un secondo modo di fare la stessa cosa.
--
-- Applicazione: supabase db push
-- Rollback:     drop table studio_modelli;
--               alter table billing_plans drop column max_modelli_organici,
--                 drop column max_modelli_ads;

create table if not exists studio_modelli (
  id           bigserial primary key,
  brand        text,
  tipo         text not null check (tipo in ('organico','ads')),
  nome         text not null,
  descrizione  text,
  -- il riferimento: si carica dopo, e finché manca la card resta una bozza
  video_url    text,
  cover_url    text,
  fonte        text,
  -- quale struttura applica quando parte il risviluppo (id da lib/studio/flows.ts)
  flow         text,
  durata_s     int,
  tag          text[] not null default '{}',
  -- lo pubblichi tu quando è pronto: una card senza video non aiuta nessuno
  attivo       boolean not null default false,
  sort         int not null default 100,
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table studio_modelli is
  'Card di contenuti organici e ads con un video di riferimento, da cui parte il risviluppo guidato. brand NULL = piattaforma.';
comment on column studio_modelli.attivo is
  'Una card senza video non aiuta nessuno: si pubblica quando il riferimento c''è.';

create index if not exists idx_modelli_vetrina on studio_modelli(tipo, sort) where attivo;
create index if not exists idx_modelli_brand on studio_modelli(brand) where brand is not null;

-- Quanti ne vede ciascun piano. NULL = nessun limite.
alter table billing_plans
  add column if not exists max_modelli_organici int,
  add column if not exists max_modelli_ads int;

comment on column billing_plans.max_modelli_organici is
  'Quante card organiche vede questo piano. NULL = tutte.';

alter table studio_modelli enable row level security;
revoke all on studio_modelli from anon, authenticated;
