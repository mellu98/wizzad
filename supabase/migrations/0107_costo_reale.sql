-- 0107 — Il costo reale di ogni generazione.
--
-- COSA C'ERA GIA' (e che NON si duplica):
--   ai_spend   → una riga per generazione, in euro, con reserved/actual/status.
--   ai_usage   → una riga per chiamata a Claude, con token separati e costo.
--   studio_jobs→ i parametri (durata, operazione, modello), la latenza
--                (started_at → finished_at) e i CREDITI restituiti dal
--                fornitore in output->>'crediti'.
--   llm_prezzi → il listino di Claude, in euro per milione di token.
--
-- Il registro per-generazione richiesto esiste quindi da tempo: creare un
-- `provider_costs` accanto ad `ai_spend` significherebbe due verita' sullo
-- stesso euro, ed e' esattamente cio' che la regola «l'account E' l'abbonamento»
-- vieta altrove.
--
-- COSA MANCAVA DAVVERO, ed e' quello che questa migration aggiunge:
--
-- 1. IL PREZZO DI UN CREDITO NON ERA VERSIONATO. Stava come scalare unico
--    nella configurazione dell'integrazione KIE (`eur_per_credito`). Con un
--    solo numero, il giorno in cui il fornitore ritocca il listino TUTTA la
--    storia si ri-prezza al tasso nuovo: il costo di marzo cambia in agosto.
--    E' la stessa ragione per cui i costi del P&L stanno in `cost_rules` con
--    `valid_from`. Qui nasce `listino_fornitori`, con la stessa forma.
--
--    Nota su Claude: llm_prezzi NON ha bisogno di versione perche' il costo
--    viene calcolato al momento della chiamata e SCRITTO in ai_usage.cost_eur.
--    La storia e' gia' congelata riga per riga. Per KIE no: il costo in euro
--    non era scritto (350 righe su 423 hanno solo la stima), e i crediti da
--    soli non sono un prezzo. Versionare serve dove la storia si ricalcola.
--
-- 2. NON C'ERA UN POSTO DOVE REGISTRARE LA RICONCILIAZIONE con la fattura del
--    fornitore. Nasce `riconciliazioni` (+ righe), perche' «il conto chiude
--    entro il 3%» e' un fatto con una data, non un'impressione.
--
-- 3. NON C'ERA UNA VISTA CHE DICESSE QUANTO COSTA UNA COSA. Il costo per tipo
--    di output e' il numero da cui si costruisce un listino, e senza quello
--    ogni prezzo e' arbitrario.
--
-- ROLLBACK:
--   drop view if exists v_margine_piano, v_costo_brand_mese, v_costo_progetto,
--     v_costo_output, v_costo_generazione cascade;
--   drop function if exists tipo_output(text, numeric);
--   drop table if exists riconciliazione_righe, riconciliazioni, listino_fornitori;
--   drop index if exists studio_jobs_spend_idx;

-- ─────────────────────────────────────────────────────────────
-- 1. Il listino dei fornitori, con validita'
-- ─────────────────────────────────────────────────────────────

create table if not exists listino_fornitori (
  id            bigserial primary key,
  fornitore     text not null,                    -- 'kie', 'elevenlabs', 'higgsfield'
  unita         text not null,                    -- 'credito', 'carattere', 'secondo'
  prezzo_eur    numeric not null check (prezzo_eur >= 0),
  -- La valuta di origine si conserva: la fattura di KIE e' in dollari, e un
  -- prezzo convertito senza il suo cambio non si puo' verificare contro la
  -- fattura. Il sistema conta in euro (regola del P&L), ma la prova resta.
  valuta_origine text,
  prezzo_origine numeric,
  cambio         numeric,
  valid_from    date not null,
  valid_to      date,                             -- null = ancora valido
  fonte         text,                             -- dove l'hai letto: fattura, pagina prezzi
  nota          text,
  creato_il     timestamptz not null default now()
);

-- Due prezzi che partono lo stesso giorno per la stessa unita' sono un errore
-- di inserimento, non una scelta: quale dei due varrebbe?
create unique index if not exists listino_fornitori_uq
  on listino_fornitori (fornitore, unita, valid_from);
create index if not exists listino_fornitori_finestra_idx
  on listino_fornitori (fornitore, unita, valid_from desc);

comment on table listino_fornitori is
  'Prezzo unitario di un fornitore con validita temporale. Cambiare un prezzo NON riscrive la storia: si chiude la riga vecchia con valid_to e se ne apre una nuova.';

-- ─────────────────────────────────────────────────────────────
-- 2. La riconciliazione con la fattura del fornitore
-- ─────────────────────────────────────────────────────────────

create table if not exists riconciliazioni (
  id                 bigserial primary key,
  fornitore          text not null,
  periodo_da         date not null,
  periodo_a          date not null,
  -- Quello che dice la fattura, nella sua valuta e in euro.
  valuta             text,
  totale_fornitore   numeric,
  totale_fornitore_eur numeric,
  -- Quello che diciamo noi, sommato dalle nostre righe.
  totale_interno_eur numeric,
  righe_fornitore    integer not null default 0,
  righe_agganciate   integer not null default 0,
  -- scarto = (interno - fornitore) / fornitore. Positivo = abbiamo contato
  -- piu' del dovuto; negativo = stiamo spendendo piu' di quanto registriamo,
  -- ed e' il verso che brucia margine senza farsi vedere.
  scarto_pct         numeric,
  stato              text not null default 'aperta',   -- aperta | chiusa | fuori_soglia
  nota               text,
  attore             text,
  creato_il          timestamptz not null default now()
);
create index if not exists riconciliazioni_periodo_idx
  on riconciliazioni (fornitore, periodo_a desc);

-- Le righe della fattura che non si agganciano a nessuna nostra generazione
-- sono l'informazione piu' utile del giro: sono spesa che esiste e che il
-- sistema non sa di aver fatto. Si conservano, non si contano e basta.
create table if not exists riconciliazione_righe (
  id             bigserial primary key,
  riconciliazione_id bigint not null references riconciliazioni(id) on delete cascade,
  external_id    text,
  descrizione    text,
  quantita       numeric,
  importo        numeric,
  importo_eur    numeric,
  job_id         bigint,
  spend_id       bigint,
  esito          text not null,   -- 'agganciata' | 'orfana' | 'scarto'
  nota           text
);
create index if not exists riconciliazione_righe_idx
  on riconciliazione_righe (riconciliazione_id, esito);

-- Il join fra la spesa e i suoi parametri passava da qui senza indice.
create index if not exists studio_jobs_spend_idx
  on studio_jobs (spend_id) where spend_id is not null;

-- ─────────────────────────────────────────────────────────────
-- 3. Il tipo di output — una definizione sola
-- ─────────────────────────────────────────────────────────────
--
-- La classificazione sta QUI e non in TypeScript perche' l'aggregazione
-- avviene in SQL: due definizioni della stessa etichetta finirebbero per
-- dare due numeri diversi alla stessa domanda.
--
-- Le soglie sono quelle che i modelli video accettano davvero (Kling: minimo
-- 3s, massimo 15s), non buckets rotondi inventati.

create or replace function tipo_output(p_kind text, p_durata numeric)
returns text language sql immutable as $$
  select case
    when p_kind = 'image' then 'immagine'
    when p_kind = 'voice' then 'voce'
    when p_kind <> 'video' then coalesce(p_kind, 'ignoto')
    when p_durata is null  then 'clip (durata ignota)'
    when p_durata <= 5     then 'clip fino a 5s'
    when p_durata <= 10    then 'clip 6-10s'
    when p_durata <= 15    then 'clip 11-15s'
    else 'clip oltre 15s'
  end;
$$;

-- ─────────────────────────────────────────────────────────────
-- 4. La spina dorsale: una riga per generazione, col suo costo
-- ─────────────────────────────────────────────────────────────
--
-- Il costo ha tre provenienze, in ordine di forza, e la vista DICHIARA quale
-- ha usato invece di sommarle zitte:
--
--   'fornitore' → il fornitore ha confermato un importo in euro (actual);
--   'listino'   → il fornitore ha detto i CREDITI e noi abbiamo il prezzo di
--                 un credito valido QUEL giorno. E' costo reale quanto il
--                 primo: l'unita' e' sua, la conversione e' documentata;
--   'stima'     → non sappiamo. Resta la prenotazione, marcata come stima.
--
-- Una riga senza prezzo a listino e senza actual non diventa zero: diventa
-- stima dichiarata. Un margine calcolato su un prezzo inventato e' peggio di
-- un margine assente, perche' il primo lo credi.

create or replace view v_costo_generazione
with (security_invoker = on) as
select
  s.id                              as spend_id,
  j.id                              as job_id,
  s.brand,
  s.day,
  s.provider,
  s.kind,
  coalesce(j.model, '(ignoto)')     as model,
  coalesce(j.input->>'op',
    case when s.kind = 'video' then 'clip' else 'immagine' end) as operazione,
  nullif(j.input->>'durata','')::numeric        as durata_s,
  tipo_output(s.kind, nullif(j.input->>'durata','')::numeric) as tipo_output,
  coalesce(j.project_id, s.project_id)          as project_id,
  j.scene_id,
  j.avatar_id,
  j.external_id,
  s.status                          as stato_spesa,
  j.status                          as stato_job,
  -- Andata a vuoto: la spesa e' stata rilasciata oppure il job e' in errore.
  (s.status = 'released' or j.status = 'error') as a_vuoto,
  (j.output->>'crediti')::numeric   as crediti,
  s.reserved,
  s.actual,
  p.prezzo_eur                      as prezzo_unitario,
  case
    when s.actual is not null and s.actual > 0 then s.actual
    when (j.output->>'crediti')::numeric > 0 and p.prezzo_eur is not null
      then round((j.output->>'crediti')::numeric * p.prezzo_eur, 5)
    when s.status = 'released' and (j.output->>'crediti')::numeric is null then 0
    else s.reserved
  end                               as costo_eur,
  case
    when s.actual is not null and s.actual > 0 then 'fornitore'
    when (j.output->>'crediti')::numeric > 0 and p.prezzo_eur is not null then 'listino'
    when s.status = 'released' and (j.output->>'crediti')::numeric is null then 'nessuna'
    else 'stima'
  end                               as fonte_costo,
  extract(epoch from (j.finished_at - coalesce(j.started_at, j.created_at)))::integer as latenza_s,
  s.created_at,
  j.error                           as errore
from ai_spend s
left join studio_jobs j on j.spend_id = s.id
left join lateral (
  select l.prezzo_eur
  from listino_fornitori l
  where l.fornitore = s.provider
    and l.unita = 'credito'
    and l.valid_from <= s.day
    and (l.valid_to is null or l.valid_to >= s.day)
  order by l.valid_from desc
  limit 1
) p on true;

comment on view v_costo_generazione is
  'Una riga per generazione con il costo e la sua PROVENIENZA. Da qui si risale dalla clip al suo costo con un solo indice (studio_jobs.spend_id).';

-- ─────────────────────────────────────────────────────────────
-- 5. Il costo per tipo di output — la tabella da dare al commerciale
-- ─────────────────────────────────────────────────────────────
--
-- Le colonne che contano non sono la media e basta: sono la media, la
-- MEDIANA (una generazione da 15s in mezzo a cento da 5s sposta la media e
-- non sposta il prezzo che devi fare) e QUANTA PARTE del numero e' stima.
-- Una riga costruita all'80% su stime non e' un costo: e' un'ipotesi, e va
-- letta come tale prima di diventare un listino.

create or replace view v_costo_output
with (security_invoker = on) as
select
  tipo_output,
  model,
  count(*)                                                   as generazioni,
  count(*) filter (where not a_vuoto)                        as riuscite,
  count(*) filter (where a_vuoto)                            as fallite,
  round(avg(costo_eur) filter (where not a_vuoto), 5)        as costo_medio,
  round((percentile_cont(0.5) within group (order by costo_eur)
         filter (where not a_vuoto))::numeric, 5)            as costo_mediano,
  round(min(costo_eur) filter (where not a_vuoto), 5)        as costo_min,
  round(max(costo_eur) filter (where not a_vuoto), 5)        as costo_max,
  round(sum(costo_eur) filter (where not a_vuoto), 4)        as costo_totale,
  -- Il margine bruciato: quello che i fallimenti hanno comunque pagato.
  round(sum(costo_eur) filter (where a_vuoto), 4)            as costo_bruciato,
  count(*) filter (where fonte_costo in ('fornitore','listino')) as righe_reali,
  count(*) filter (where fonte_costo = 'stima')              as righe_stimate,
  round(avg(latenza_s) filter (where not a_vuoto))           as latenza_media_s,
  round(avg(durata_s) filter (where not a_vuoto), 1)         as durata_media_s,
  min(day)                                                   as dal,
  max(day)                                                   as al
from v_costo_generazione
group by tipo_output, model;

-- ─────────────────────────────────────────────────────────────
-- 6. Il costo di un'ad intera
-- ─────────────────────────────────────────────────────────────
--
-- «Mini-VSL» e «VSL 10 minuti» non sono generazioni: sono PROGETTI fatti di
-- decine di generazioni. Chiedere «quanto costa una VSL» a una tabella di
-- singole clip non ha risposta — la risposta e' qui, e il fattore che decide
-- e' il numero di scene, non il nome del formato.

create or replace view v_costo_progetto
with (security_invoker = on) as
select
  g.project_id,
  g.brand,
  min(g.day)                                          as iniziato,
  max(g.day)                                          as finito,
  count(*)                                            as generazioni,
  count(*) filter (where g.kind = 'video' and not g.a_vuoto) as clip,
  count(*) filter (where g.kind = 'image' and not g.a_vuoto) as immagini,
  count(*) filter (where g.a_vuoto)                   as fallite,
  round(sum(g.durata_s) filter (where not g.a_vuoto), 1) as secondi_video,
  case
    when coalesce(sum(g.durata_s) filter (where not g.a_vuoto), 0) = 0 then 'senza video'
    when sum(g.durata_s) filter (where not g.a_vuoto) <= 30  then 'ad corta (fino a 30s)'
    when sum(g.durata_s) filter (where not g.a_vuoto) <= 90  then 'ad media (30-90s)'
    when sum(g.durata_s) filter (where not g.a_vuoto) <= 240 then 'mini-VSL (1,5-4 min)'
    else 'VSL (oltre 4 min)'
  end                                                 as formato,
  round(sum(g.costo_eur) filter (where not g.a_vuoto), 4) as costo_eur,
  round(sum(g.costo_eur) filter (where g.a_vuoto), 4)     as costo_bruciato,
  count(*) filter (where g.fonte_costo = 'stima')      as righe_stimate
from v_costo_generazione g
where g.project_id is not null
group by g.project_id, g.brand;

-- ─────────────────────────────────────────────────────────────
-- 7. Chi consuma, mese per mese — e quanto paga
-- ─────────────────────────────────────────────────────────────
--
-- I power user che erodono il margine si vedono solo mettendo costo e ricavo
-- sulla stessa riga. Il ricavo mensile e' il canone dell'account: quello che
-- entra ogni mese a prescindere da quanto genera.
--
-- Il mese e' su Europe/Rome come tutto il resto delle aggregazioni.

create or replace view v_costo_brand_mese
with (security_invoker = on) as
select
  g.brand,
  a.name                                              as nome,
  a.plan                                              as piano,
  date_trunc('month', (g.created_at at time zone 'Europe/Rome'))::date as mese,
  count(*)                                            as generazioni,
  round(sum(g.costo_eur) filter (where not g.a_vuoto), 4) as costo_eur,
  round(sum(g.costo_eur) filter (where g.a_vuoto), 4)     as costo_bruciato,
  count(*) filter (where g.fonte_costo = 'stima')      as righe_stimate,
  coalesce(a.monthly_price, bp.prezzo_mese)           as ricavo_mese,
  -- La quota del canone che se ne va in generazione. Null quando non c'e' un
  -- canone: senza ricavo la percentuale non e' zero, e' assente.
  case when coalesce(a.monthly_price, bp.prezzo_mese) > 0
    then round(sum(g.costo_eur) / coalesce(a.monthly_price, bp.prezzo_mese), 4)
  end                                                 as quota_ricavo
from v_costo_generazione g
left join accounts a on a.brand = g.brand
left join billing_plans bp on bp.slug = a.plan
group by g.brand, a.name, a.plan, 4, a.monthly_price, bp.prezzo_mese;

-- ─────────────────────────────────────────────────────────────
-- 8. Il margine per piano
-- ─────────────────────────────────────────────────────────────
--
-- Ricavo medio meno costo medio, per tier. Gli account in prova entrano nel
-- costo e NON nel ricavo: e' l'unico modo di vedere quanto costa far provare.

create or replace view v_margine_piano
with (security_invoker = on) as
select
  coalesce(m.piano, '(senza piano)')                  as piano,
  bp.nome                                             as nome_piano,
  count(distinct m.brand)                             as account,
  round(avg(m.ricavo_mese), 2)                        as ricavo_medio,
  round(avg(m.costo_eur), 4)                          as costo_medio,
  round(avg(m.ricavo_mese) - avg(m.costo_eur), 4)     as margine_medio,
  case when avg(m.ricavo_mese) > 0
    then round(1 - avg(m.costo_eur) / avg(m.ricavo_mese), 4)
  end                                                 as margine_pct,
  round(sum(m.costo_eur), 4)                          as costo_totale,
  round(sum(m.costo_bruciato), 4)                     as bruciato_totale
from v_costo_brand_mese m
left join billing_plans bp on bp.slug = m.piano
group by 1, bp.nome;

-- ─────────────────────────────────────────────────────────────
-- 9. Permessi: le viste non si aprono da sole
-- ─────────────────────────────────────────────────────────────
-- security_invoker sopra fa applicare la RLS delle tabelle sotto; qui si
-- toglie comunque ogni permesso ad anon e authenticated, perche' una vista
-- e' leggibile per default e la chiave anon e' pubblica per costruzione.

revoke all on listino_fornitori, riconciliazioni, riconciliazione_righe from anon, authenticated;
revoke all on v_costo_generazione, v_costo_output, v_costo_progetto,
  v_costo_brand_mese, v_margine_piano from anon, authenticated;

alter table listino_fornitori enable row level security;
alter table riconciliazioni enable row level security;
alter table riconciliazione_righe enable row level security;
