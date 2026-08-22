-- 0113 — La coda vive sul server.
--
-- «Genera tutto» era un ciclo for nel BROWSER: una POST per scena, poi
-- un'attesa. Chiudere la scheda a meta' batch lasciava le scene successive
-- non avviate — le gia' partite arrivavano (il callback le raccoglie), le
-- altre mai. Un'ad da 28 scene lasciata a meta' era un'ad da riprendere a mano.
--
-- La tabella e' il PIANO DI LAVORO, non un registro di esecuzione: le
-- generazioni vere restano in `studio_jobs` (con budget, costo e stato del
-- fornitore), e una voce della coda si chiude quando la SUA generazione e'
-- stata CONSEGNATA al fornitore. Da li' in poi e' mestiere di studio_jobs:
-- due tabelle che tracciano lo stesso volo sono due verita' che divergono.
--
-- Il motore non e' un processo che gira sempre — su serverless non esiste —
-- ma tre momenti che gia' accadono: il callback del fornitore (ogni consegna
-- libera un posto e tira la prossima: e' cosi' che un batch avanza a scheda
-- chiusa), il polling della pagina, e la rotta della coda.
--
-- Stati:
--   in_attesa → aspetta un posto (o il frame della sua scena, o una riprova)
--   avviata   → consegnata al fornitore, job_id valorizzato. TERMINALE qui.
--   fatta     → chiusa senza spendere: il risultato esisteva gia'
--   fallita   → tre tentativi o errore definitivo; l'errore vero e' scritto
--   annullata → fermata dal CEO, o sostituita da un nuovo accodamento
--
-- ROLLBACK:
--   drop table if exists studio_coda;
--   (e riapplicare la v_coda_stato di 0112)

create table if not exists studio_coda (
  id            bigserial primary key,
  brand         text not null references brands(id),
  project_id    bigint not null,
  scene_id      bigint not null,
  tipo          text not null check (tipo in ('immagine','video','lipsync')),
  ordine        integer not null default 0,
  stato         text not null default 'in_attesa'
                check (stato in ('in_attesa','avviata','fatta','fallita','annullata')),
  tentativi     integer not null default 0,
  riprova_dopo  timestamptz,
  errore        text,
  job_id        bigint,
  creato_il     timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);

-- Una voce APERTA per scena e tipo: premere «Genera tutto» due volte non deve
-- produrre due clip della stessa scena. Parziale sulle aperte: la storia
-- (fatta, fallita, annullata) puo' accumularsi quanto vuole.
create unique index if not exists studio_coda_aperta_uq
  on studio_coda (scene_id, tipo) where stato = 'in_attesa';
-- Il drain legge le aperte in ordine: e' la query che gira piu' spesso.
create index if not exists studio_coda_drain_idx
  on studio_coda (stato, ordine, id) where stato = 'in_attesa';
create index if not exists studio_coda_progetto_idx
  on studio_coda (project_id, stato);
create index if not exists studio_coda_brand_idx
  on studio_coda (brand, stato);

alter table studio_coda enable row level security;
revoke all on studio_coda from anon, authenticated;

-- La vista dello stato si estende: in volo (studio_jobs) E in attesa
-- (studio_coda), per brand. Prima mostrava solo il volo — che era tutto
-- quello che esisteva, perche' l'attesa viveva nella memoria di una scheda
-- del browser e non si poteva interrogare.
create or replace view v_coda_stato
with (security_invoker = on) as
with volo as (
  select
    j.brand,
    count(*) filter (where j.status in ('queued','running'))                    as in_volo,
    count(*) filter (where j.status = 'running' and j.kind = 'image')           as immagini,
    count(*) filter (where j.status = 'running' and j.kind = 'video')           as clip,
    round(max(extract(epoch from (now() - j.created_at)))
          filter (where j.status in ('queued','running')))                      as attesa_max_s,
    count(*) filter (where j.status in ('queued','running')
                       and j.created_at < now() - interval '20 minutes')        as appesi,
    count(distinct j.project_id) filter (where j.status in ('queued','running')) as progetti
  from studio_jobs j
  group by j.brand
),
attesa as (
  select brand,
    count(*)                                            as in_attesa,
    count(*) filter (where riprova_dopo > now())        as in_riprova,
    min(riprova_dopo) filter (where riprova_dopo > now()) as prossima_ripresa
  from studio_coda
  where stato = 'in_attesa'
  group by brand
)
select
  coalesce(v.brand, a.brand)        as brand,
  coalesce(v.in_volo, 0)            as in_volo,
  coalesce(v.immagini, 0)           as immagini,
  coalesce(v.clip, 0)               as clip,
  v.attesa_max_s,
  coalesce(v.appesi, 0)             as appesi,
  coalesce(v.progetti, 0)           as progetti,
  coalesce(a.in_attesa, 0)          as in_attesa,
  coalesce(a.in_riprova, 0)         as in_riprova,
  a.prossima_ripresa
from volo v
full outer join attesa a on a.brand = v.brand
where coalesce(v.in_volo, 0) > 0 or coalesce(a.in_attesa, 0) > 0;

revoke all on v_coda_stato from anon, authenticated;
