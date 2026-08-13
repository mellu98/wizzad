-- Il mercato: chi c'è, quanto costa, quanto pesa.
--
-- Non è una tabella di marketing: è la base su cui si decide prezzo,
-- posizionamento e dove NON andare. Regola ferma come nel resto del sistema:
-- ogni riga porta la fonte e la data in cui è stata verificata. Un prezzo
-- senza fonte è un'opinione, e i prezzi di questo mercato cambiano ogni
-- trimestre.
--
-- Applicata su fpmdjyibriirwkvuweua il 2026-08-13.
-- Rollback: drop view v_mercato_movimenti, v_mercato_categoria;
--           drop table mercato_lezioni, competitor_snapshots, competitors;

create table if not exists competitors (
  id            bigserial primary key,
  slug          text unique not null,
  nome          text not null,
  categoria     text not null,   -- community | creative_ai | creative_intel | analytics | tracking | logistica | formazione
  mercato       text not null default 'usa',      -- usa | italia | globale
  sito          text,
  fondatore     text,
  descrizione   text,
  modello       text,
  prezzo_da     numeric,
  prezzo_a      numeric,
  valuta        text not null default 'USD',
  prezzo_note   text,
  pubblico      text,
  forza         text,
  debolezza     text,
  overlap       text not null default 'parziale', -- diretto | parziale | adiacente
  minaccia      int  not null default 3,          -- 1 bassa, 5 alta
  cosa_impariamo text,
  -- true solo per noi: la riga di Jarvis sta nella stessa tabella, così i
  -- confronti includono il nostro prezzo invece di tenerlo a mente
  noi           boolean not null default false,
  fonte_url     text,
  verificato_il date,
  attivo        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists idx_competitors_categoria on competitors (categoria, mercato);

-- Le rilevazioni nel tempo: un prezzo è un fatto datato. Serve a vedere se il
-- mercato sale (e possiamo alzare) o scende (e stiamo per essere tagliati sotto).
create table if not exists competitor_snapshots (
  id            bigserial primary key,
  competitor_id bigint not null references competitors(id) on delete cascade,
  rilevato_il   date not null default current_date,
  prezzo_da     numeric,
  prezzo_a      numeric,
  valuta        text,
  membri        int,
  follower      int,
  nota          text,
  fonte_url     text,
  created_at    timestamptz not null default now(),
  unique (competitor_id, rilevato_il)
);

create index if not exists idx_snapshots_comp on competitor_snapshots (competitor_id, rilevato_il desc);

-- Le lezioni operative: cosa ci portiamo a casa, con la prova accanto e la
-- decisione presa. Senza questa tabella la ricerca resta lettura.
create table if not exists mercato_lezioni (
  id            bigserial primary key,
  titolo        text not null,
  evidenza      text not null,
  decisione     text,
  stato         text not null default 'aperta',  -- aperta | applicata | scartata
  competitor_id bigint references competitors(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- La fotografia per categoria. Come il resto del sistema, il calcolo sta
-- nella view: nessun valore aggregato viene scritto in tabella.
create or replace view v_mercato_categoria as
select
  categoria,
  mercato,
  count(*) filter (where not noi)                                   as quanti,
  min(prezzo_da) filter (where not noi and prezzo_da > 0)           as prezzo_min,
  max(coalesce(prezzo_a, prezzo_da)) filter (where not noi)         as prezzo_max,
  round(avg(prezzo_da) filter (where not noi and prezzo_da > 0), 0) as prezzo_medio_ingresso,
  round(avg(minaccia) filter (where not noi), 1)                    as minaccia_media,
  count(*) filter (where not noi and overlap = 'diretto')           as diretti
from competitors
where attivo
group by categoria, mercato;

-- L'ultima rilevazione per competitor, con la variazione sulla precedente:
-- è il segnale che il mercato si sta muovendo.
create or replace view v_mercato_movimenti as
with ordinati as (
  select
    s.*, c.nome, c.slug, c.categoria,
    lag(s.prezzo_da) over (partition by s.competitor_id order by s.rilevato_il) as prezzo_da_prec,
    lag(s.membri)    over (partition by s.competitor_id order by s.rilevato_il) as membri_prec,
    row_number()     over (partition by s.competitor_id order by s.rilevato_il desc) as rn
  from competitor_snapshots s
  join competitors c on c.id = s.competitor_id
)
select
  competitor_id, slug, nome, categoria, rilevato_il,
  prezzo_da, prezzo_da_prec,
  case when prezzo_da_prec is not null and prezzo_da_prec <> 0
       then round((prezzo_da - prezzo_da_prec) / prezzo_da_prec * 100, 1) end as prezzo_var_pct,
  membri, membri_prec,
  case when membri_prec is not null and membri_prec <> 0
       then round((membri - membri_prec)::numeric / membri_prec * 100, 1) end as membri_var_pct,
  nota, fonte_url
from ordinati
where rn = 1;

alter table competitors          enable row level security;
alter table competitor_snapshots enable row level security;
alter table mercato_lezioni      enable row level security;
