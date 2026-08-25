-- Brandtracker — i brand che studi, le loro ads, e cosa se ne impara.
--
-- Il segnale che conta in un'ad altrui non è quanti like ha: è da QUANTO
-- TEMPO gira. Un'ad che spende da sei settimane sta pagando; una vista una
-- volta sola non dice niente. Per questo la durata non è un campo che si
-- aggiorna: è la distanza fra il primo e l'ultimo avvistamento, e un
-- avvistamento è una RIGA. Cancellare la storia per tenere un contatore
-- aggiornato è il modo di non poter più rispondere «da quanto gira».
--
-- Nessuno scraping automatico, e non è una mancanza temporanea: le librerie
-- ads non hanno un accesso pubblico lecito per le inserzioni commerciali, e i
-- servizi che le prendono lo fanno violando i termini. Le ads si incollano o
-- si importano, e ogni riga dichiara la sua `fonte` — la stessa regola già
-- scritta per gli account seguiti nel Clipping.
--
-- L'insight è una LETTURA, non una colonna: la struttura di un'ad la legge lo
-- stesso lettore delle statiche (`leggiRiferimento`), e ogni lettura resta.
-- Rileggere un'ad dopo che il brand l'ha ritoccata non deve cancellare cosa
-- diceva prima: è esattamente il confronto che serve.

create table if not exists ref_brands (
  id            bigserial primary key,
  brand         text not null references brands(id) on delete cascade,
  nome          text not null,
  sito          text,
  mercato       text,
  -- Da dove si guardano le sue ads: il link alla libreria, aperto a mano.
  library_url   text,
  perche        text,
  attivo        boolean not null default true,
  creato_il     timestamptz not null default now()
);
create unique index if not exists idx_ref_brands_nome on ref_brands(brand, lower(nome));

create table if not exists ref_ads (
  id            bigserial primary key,
  brand         text not null references brands(id) on delete cascade,
  ref_brand_id  bigint not null references ref_brands(id) on delete cascade,
  -- L'immagine o il fotogramma dell'ad. Può essere un asset nostro (caricato)
  -- o un URL esterno: in entrambi i casi è ciò che il lettore guarda.
  url           text not null,
  asset_id      bigint references studio_assets(id) on delete set null,
  tipo          text not null default 'statica' check (tipo in ('statica', 'video')),
  formato       text,
  titolo        text,
  destinazione  text,
  -- La longevità si calcola da qui, e queste due date le muovono SOLO gli
  -- avvistamenti: scriverle a mano vorrebbe dire poter dichiarare una durata
  -- che nessuno ha visto.
  prima_vista   date not null default (now() at time zone 'Europe/Rome')::date,
  ultima_vista  date not null default (now() at time zone 'Europe/Rome')::date,
  attiva        boolean not null default true,
  fonte         text not null default 'manuale',
  note          text,
  creato_il     timestamptz not null default now()
);
create index if not exists idx_ref_ads_brand on ref_ads(brand, ref_brand_id, attiva);

create table if not exists ref_avvistamenti (
  id            bigserial primary key,
  brand         text not null references brands(id) on delete cascade,
  ref_ad_id     bigint not null references ref_ads(id) on delete cascade,
  il            date not null default (now() at time zone 'Europe/Rome')::date,
  attiva        boolean not null default true,
  fonte         text not null default 'manuale',
  nota          text
);
-- Due fotografie della stessa ad nello stesso giorno sono la stessa
-- fotografia: senza questo vincolo, aprire due volte la pagina raddoppierebbe
-- la storia senza aggiungere un'informazione.
create unique index if not exists idx_ref_avvist_giorno on ref_avvistamenti(ref_ad_id, il);

create table if not exists ref_letture (
  id            bigserial primary key,
  brand         text not null references brands(id) on delete cascade,
  ref_ad_id     bigint not null references ref_ads(id) on delete cascade,
  -- La stessa forma che le statiche già sanno leggere e riusare.
  struttura     jsonb,
  -- Quello che si impara e che si confronta fra ads dello stesso brand.
  angolo        text,
  leva          text,
  promessa      text,
  pubblico      text,
  meccanismo    text,
  modello       text,
  letta_il      timestamptz not null default now(),
  errore        text
);
create index if not exists idx_ref_letture_ad on ref_letture(ref_ad_id, letta_il desc);

-- ── Le viste: niente valore calcolato finisce in tabella ────────────────────

-- Quanto regge un'ad. `giorni` è la distanza fra il primo e l'ultimo
-- avvistamento: con una sola fotografia è zero, ed è la verità — «vista una
-- volta» non è «gira da un giorno».
create or replace view v_ref_ad_longevita
with (security_invoker = on) as
select
  a.id, a.brand, a.ref_brand_id, a.url, a.tipo, a.titolo, a.attiva,
  a.prima_vista, a.ultima_vista,
  (a.ultima_vista - a.prima_vista)                         as giorni,
  (select count(*) from ref_avvistamenti v where v.ref_ad_id = a.id) as avvistamenti,
  (select count(*) from ref_letture l where l.ref_ad_id = a.id and l.struttura is not null) as letture,
  (select l.angolo from ref_letture l where l.ref_ad_id = a.id and l.angolo is not null
     order by l.letta_il desc limit 1)                      as angolo
from ref_ads a;

-- Il quadro di un brand seguito. `mai_fotografata` è la spia che conta: un
-- brand aggiunto e mai più guardato non produce nessuna longevità, e da fuori
-- sembra un concorrente che non fa ads.
create or replace view v_ref_brand_stato
with (security_invoker = on) as
select
  b.id, b.brand, b.nome, b.sito, b.mercato, b.library_url, b.perche, b.attivo,
  count(a.id)                                        as ads,
  count(a.id) filter (where a.attiva)                as ads_attive,
  coalesce(max(a.ultima_vista - a.prima_vista), 0)   as giorni_max,
  max(a.ultima_vista)                                as ultima_fotografia,
  count(a.id) filter (where a.id in (select ref_ad_id from ref_letture where struttura is not null)) as ads_lette,
  (max(a.ultima_vista) is null)                      as mai_fotografata
from ref_brands b
left join ref_ads a on a.ref_brand_id = b.id
group by b.id;

-- Cosa si ripete. È l'insight che una singola ad non può dare: un angolo usato
-- una volta è un tentativo, usato sei volte è la strategia del brand — e la
-- somma dei giorni dice se quella strategia sta anche pagando.
create or replace view v_ref_angoli
with (security_invoker = on) as
select
  l.brand, a.ref_brand_id, lower(trim(l.angolo)) as angolo,
  count(distinct a.id)                            as ads,
  sum(a.ultima_vista - a.prima_vista)             as giorni_totali,
  max(a.ultima_vista - a.prima_vista)             as giorni_max
from ref_letture l
join ref_ads a on a.id = l.ref_ad_id
where l.angolo is not null and trim(l.angolo) <> ''
group by l.brand, a.ref_brand_id, lower(trim(l.angolo));

alter table ref_brands       enable row level security;
alter table ref_ads          enable row level security;
alter table ref_avvistamenti enable row level security;
alter table ref_letture      enable row level security;

revoke all on ref_brands, ref_ads, ref_avvistamenti, ref_letture from anon, authenticated;
revoke all on v_ref_ad_longevita, v_ref_brand_stato, v_ref_angoli from anon, authenticated;

comment on table ref_ads is
  'Un''ad di un brand seguito. prima_vista/ultima_vista le muovono solo gli avvistamenti: la durata è vista, non dichiarata.';
comment on table ref_letture is
  'Un insight è una lettura datata, non una colonna: rileggere un''ad ritoccata non cancella cosa diceva prima.';

-- Rollback:
--   drop view v_ref_angoli, v_ref_brand_stato, v_ref_ad_longevita;
--   drop table ref_letture, ref_avvistamenti, ref_ads, ref_brands;
