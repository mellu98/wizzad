-- Le ads video dei concorrenti: si trascrivono, si leggono, e la loro data
-- di partenza dichiarata da Meta conta come durata.
--
-- Perché serve. Il Brandtracker leggeva solo IMMAGINI: un'ad video si poteva
-- aggiungere (`tipo = 'video'`) ma «Studia» guardava un'immagine che non c'era.
-- E le ads americane — il mercato dei bite su misura e da bollire, più avanti
-- del nostro — l'archivio ufficiale non le restituisce (le commerciali solo
-- UE e Regno Unito): si caricano a mano, e la data «Started running on» che
-- Meta mostra sulla loro pagina è l'unico segnale di longevità che hanno.
--
-- 1) La trascrizione vive SULL'AD: è una proprietà del file, si paga una
--    volta, e la lettura si può rifare senza ritrascrivere. La traduzione
--    italiana sta accanto, non al posto: il gancio va letto anche com'è stato
--    detto.
alter table ref_ads add column if not exists trascrizione text;
alter table ref_ads add column if not exists trascrizione_it text;
alter table ref_ads add column if not exists lingua_audio text;
alter table ref_ads add column if not exists durata_s numeric;

-- 2) Una lettura dice DA COSA è stata fatta: l'immagine (la struttura per le
--    statiche) o la trascrizione (cosa dice l'ad). Più i tre campi che una
--    trascrizione dà e un'immagine no: il gancio parola per parola, il livello
--    di consapevolezza a cui parla, e il dettaglio (beat, prove, obiezioni
--    chiuse, invito, cosa ci si può portare via).
alter table ref_letture add column if not exists fonte text not null default 'immagine';
alter table ref_letture add column if not exists gancio text;
alter table ref_letture add column if not exists consapevolezza text;
alter table ref_letture add column if not exists dettaglio jsonb;
alter table ref_letture drop constraint if exists ref_letture_fonte_check;
alter table ref_letture add constraint ref_letture_fonte_check check (fonte in ('immagine', 'trascrizione'));

-- 3) La durata parte dal fatto più vecchio che si ha. `inizio_reale` è la data
--    di Meta (dall'API, o letta a mano sulla pagina dell'ad); `prima_vista` è
--    da quando la seguiamo. Restano due colonne — sono due fatti diversi — ma
--    la durata si conta dal primo dei due: un'ad in onda da tre mesi non ha
--    tre giorni perché abbiamo cominciato a guardarla venerdì.
--    E una lettura conta anche quando è fatta dalla trascrizione.
--    `create or replace`: le colonne restano le stesse, cambiano solo i conti,
--    e i permessi (revocati ad anon e authenticated) restano quelli di prima.
create or replace view v_ref_ad_longevita
with (security_invoker = on) as
select
  a.id, a.brand, a.ref_brand_id, a.url, a.tipo, a.titolo, a.attiva,
  a.snapshot_url, a.corpo, a.inizio_reale, a.fonte,
  a.prima_vista, a.ultima_vista,
  (a.ultima_vista - least(a.prima_vista, coalesce(a.inizio_reale, a.prima_vista))) as giorni,
  (select count(*) from ref_avvistamenti v where v.ref_ad_id = a.id) as avvistamenti,
  (select count(*) from ref_letture l where l.ref_ad_id = a.id
     and (l.struttura is not null or (l.fonte = 'trascrizione' and l.angolo is not null))) as letture,
  (select l.angolo from ref_letture l where l.ref_ad_id = a.id and l.angolo is not null
     order by l.letta_il desc limit 1)                      as angolo
from ref_ads a;

create or replace view v_ref_angoli
with (security_invoker = on) as
select
  c.brand, a.ref_brand_id, c.angolo,
  count(distinct a.id) as ads,
  sum(a.ultima_vista - least(a.prima_vista, coalesce(a.inizio_reale, a.prima_vista))) as giorni_totali,
  max(a.ultima_vista - least(a.prima_vista, coalesce(a.inizio_reale, a.prima_vista))) as giorni_max
from v_ref_angolo_corrente c
join ref_ads a on a.id = c.ref_ad_id
group by c.brand, a.ref_brand_id, c.angolo;

create or replace view v_ref_arena
with (security_invoker = on) as
select
  c.brand, c.angolo,
  count(distinct a.id) filter (where b.relazione = 'diretto')     as ads_dirette,
  count(distinct a.id) filter (where b.relazione = 'indiretto')   as ads_indirette,
  count(distinct a.id) filter (where b.relazione = 'riferimento') as ads_riferimento,
  count(distinct b.id) filter (where b.relazione = 'diretto')     as brand_diretti,
  count(distinct b.id) filter (where b.relazione = 'indiretto')   as brand_indiretti,
  coalesce(max(a.ultima_vista - least(a.prima_vista, coalesce(a.inizio_reale, a.prima_vista))) filter (where b.relazione = 'diretto'), 0)   as giorni_max_diretti,
  coalesce(max(a.ultima_vista - least(a.prima_vista, coalesce(a.inizio_reale, a.prima_vista))) filter (where b.relazione = 'indiretto'), 0) as giorni_max_indiretti,
  max(a.ultima_vista - least(a.prima_vista, coalesce(a.inizio_reale, a.prima_vista))) as giorni_max,
  max(c.letta_il) as letto_il
from v_ref_angolo_corrente c
join ref_ads a on a.id = c.ref_ad_id
join ref_brands b on b.id = a.ref_brand_id
group by c.brand, c.angolo;

create or replace view v_ref_brand_stato
with (security_invoker = on) as
select
  b.id, b.brand, b.nome, b.sito, b.mercato, b.library_url, b.perche, b.attivo,
  b.relazione, b.categoria,
  count(a.id)                                        as ads,
  count(a.id) filter (where a.attiva)                as ads_attive,
  coalesce(max(a.ultima_vista - least(a.prima_vista, coalesce(a.inizio_reale, a.prima_vista))), 0) as giorni_max,
  max(a.ultima_vista)                                as ultima_fotografia,
  count(a.id) filter (where a.id in (select ref_ad_id from ref_letture
    where struttura is not null or (fonte = 'trascrizione' and angolo is not null))) as ads_lette,
  (max(a.ultima_vista) is null)                      as mai_fotografata
from ref_brands b
left join ref_ads a on a.ref_brand_id = b.id
group by b.id;

-- Rollback:
--   ricreare v_ref_ad_longevita (0146), v_ref_angoli (0125), v_ref_arena e
--   v_ref_brand_stato (0145) con `a.ultima_vista - a.prima_vista`;
--   alter table ref_letture drop constraint ref_letture_fonte_check,
--     drop column fonte, drop column gancio, drop column consapevolezza, drop column dettaglio;
--   alter table ref_ads drop column trascrizione, drop column trascrizione_it,
--     drop column lingua_audio, drop column durata_s;
