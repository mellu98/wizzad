-- L'Ad Library API di Meta come fonte del Brandtracker.
--
-- Applicata via MCP con lo stesso SQL. Il testo integrale sta in
-- `docs/adlibrary-api.md`; qui la ragione delle scelte di schema.
--
-- Le colonne nuove NON sostituiscono `prima_vista` e `ultima_vista`: sono un
-- fatto diverso. `prima_vista` è quando l'ABBIAMO VISTA noi; `inizio_reale` è
-- quando Meta dichiara che l'ad ha cominciato a girare. Confonderli sarebbe
-- due verità sulla stessa data, e la seconda è molto più forte: la longevità
-- smette di dipendere da quante volte abbiamo guardato.

alter table ref_ads add column if not exists ad_archive_id text;
alter table ref_ads add column if not exists page_id       text;
alter table ref_ads add column if not exists page_name     text;
alter table ref_ads add column if not exists snapshot_url  text;
alter table ref_ads add column if not exists corpo         text;
alter table ref_ads add column if not exists titoli        text[];
alter table ref_ads add column if not exists descrizioni   text[];
alter table ref_ads add column if not exists piattaforme   text[];
alter table ref_ads add column if not exists lingue        text[];
alter table ref_ads add column if not exists reach_eu      bigint;
alter table ref_ads add column if not exists inizio_reale  date;
alter table ref_ads add column if not exists fine_reale    date;
alter table ref_ads add column if not exists target        jsonb;
alter table ref_ads add column if not exists pagante       text;
alter table ref_ads add column if not exists sync_il       timestamptz;

comment on column ref_ads.prima_vista is
  'Quando l''abbiamo vista noi la prima volta. Non è quando l''ad è partita.';
comment on column ref_ads.inizio_reale is
  'Quando Meta dichiara che l''ad ha cominciato a girare (Ad Library API). È un fatto, non un avvistamento.';

-- La chiave naturale dell'ingestione: reingerire non duplica, aggiorna. Ed è
-- importante che aggiorni davvero — la data di FINE arriva solo quando l'ad si
-- spegne, e senza risincronizzare un'ad spenta resterebbe «in aria» per sempre.
create unique index if not exists ref_ads_archive_uk
  on ref_ads (brand, ad_archive_id) where ad_archive_id is not null;

-- ── Le pagine Meta che un brand segue ────────────────────────────────────
--
-- Il page id è l'unità di ricerca dell'API (fino a dieci per chiamata), e non
-- coincide con `ref_brands`: un concorrente può avere più pagine, e la stessa
-- pagina può interessare a più tenant.
create table if not exists ref_pagine (
  id           bigserial primary key,
  brand        text not null,
  ref_brand_id bigint references ref_brands(id) on delete cascade,
  page_id      text not null,
  nome         text,
  paesi        text[] not null default '{IT}',
  attiva       boolean not null default true,
  ultimo_sync  timestamptz,
  ultimo_esito text,
  ads_viste    integer not null default 0,
  creato_il    timestamptz not null default now()
);
create unique index if not exists ref_pagine_uk on ref_pagine (brand, page_id);
create index if not exists ref_pagine_brand_idx on ref_pagine (brand, attiva);

-- ── Il registro delle sincronizzazioni ───────────────────────────────────
--
-- Il tetto di chiamate è dell'APP, non del brand: senza un registro comune non
-- c'è modo di sapere quante ne restano nell'ora, e il turno fra i tenant non
-- si può calcolare.
create table if not exists ref_sync (
  id         bigserial primary key,
  brand      text not null,
  page_id    text,
  chiamate   integer not null default 1,
  trovate    integer not null default 0,
  nuove      integer not null default 0,
  aggiornate integer not null default 0,
  esito      text not null,
  errore     text,
  iniziato   timestamptz not null default now()
);
create index if not exists ref_sync_ora_idx on ref_sync (iniziato desc);
create index if not exists ref_sync_brand_idx on ref_sync (brand, iniziato desc);

create or replace view v_adlibrary_tetto
with (security_invoker = on) as
select
  coalesce(sum(chiamate), 0)::int as fatte_ultima_ora,
  count(*) filter (where esito = 'errore')::int as errori_ultima_ora,
  max(iniziato) as ultima
from ref_sync
where iniziato > now() - interval '1 hour';

-- ── La longevità, adesso che può essere un fatto ─────────────────────────
--
-- `fonte_durata` viaggia col numero per la stessa ragione di `matched_by` in
-- Track'em: un dato debole non si presenta mai come una certezza.
create or replace view v_ref_ad_durata
with (security_invoker = on) as
select
  a.id, a.brand, a.ref_brand_id, a.titolo, a.page_name, a.snapshot_url, a.attiva,
  a.inizio_reale, a.fine_reale, a.prima_vista, a.ultima_vista, a.reach_eu,
  case when a.inizio_reale is not null then 'api' else 'avvistamenti' end as fonte_durata,
  case
    when a.inizio_reale is not null
      then greatest(0, (coalesce(a.fine_reale, (now() at time zone 'Europe/Rome')::date) - a.inizio_reale))
    when a.prima_vista is not null
      then greatest(0, (coalesce(a.ultima_vista, a.prima_vista) - a.prima_vista))
    else 0
  end as giorni,
  (a.inizio_reale is not null) as certa
from ref_ads a;
