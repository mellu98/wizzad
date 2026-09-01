-- Concorrenti diretti, indiretti, e brand di riferimento.
--
-- Perché la distinzione non è tassonomia. Il Brandtracker aggrega gli angoli
-- fra i brand seguiti, e un angolo che si ripete a lungo si legge come «angolo
-- provato». Ma provato DOVE cambia tutto:
--
--   * un DIRETTO vende la stessa cosa allo stesso cliente. Il suo angolo è il
--     terreno su cui ci si scontra: usarlo è uno scontro frontale, e lo vince
--     chi ha l'offerta migliore, non l'ad migliore;
--   * un INDIRETTO risolve lo stesso problema in un altro modo (per un bite
--     anti-russamento: spray, cerotti nasali, cuscini, app, CPAP). Non gli si
--     copia l'offerta, ma il suo angolo è il modo in cui il cliente inquadra
--     GIÀ il problema — ed è l'unico posto in cui si trova qualcosa che nella
--     propria categoria non sta usando nessuno;
--   * un RIFERIMENTO non compete: lo si segue per come fa le ads. Confonderlo
--     con un concorrente è il modo di credere che un angolo sia provato «nella
--     tua categoria» quando viene da un'altra.
--
-- Senza questa colonna le tre cose finivano nello stesso conto, e la media di
-- tre popolazioni diverse non descrive nessuna delle tre.

alter table ref_brands
  add column if not exists relazione text not null default 'diretto'
    check (relazione in ('diretto', 'indiretto', 'riferimento')),
  -- Cosa vende davvero. Su un indiretto è l'informazione che lo rende
  -- leggibile: «Dormisan» non dice niente, «spray nasali» sì.
  add column if not exists categoria text;

create index if not exists idx_ref_brands_relazione on ref_brands(brand, relazione, attivo);

-- ── Gli angoli: una lettura per ad, non una per rilettura ───────────────────
--
-- Correzione di un conto sbagliato. `v_ref_angoli` sommava i giorni su ogni
-- riga di `ref_letture`: un'ad riletta tre volte contava tre volte, e la
-- longevità di quell'angolo risultava tripla. L'insight è una lettura datata —
-- le vecchie restano per il confronto — ma per AGGREGARE vale l'ultima: un'ad
-- ha un angolo corrente, non tre.
create or replace view v_ref_angolo_corrente
with (security_invoker = on) as
select distinct on (l.ref_ad_id)
  l.ref_ad_id, l.brand, lower(trim(l.angolo)) as angolo, l.leva, l.promessa, l.letta_il
from ref_letture l
where l.angolo is not null and trim(l.angolo) <> ''
order by l.ref_ad_id, l.letta_il desc;

drop view if exists v_ref_angoli;
create view v_ref_angoli
with (security_invoker = on) as
select
  c.brand, a.ref_brand_id, c.angolo,
  count(distinct a.id)                  as ads,
  sum(a.ultima_vista - a.prima_vista)   as giorni_totali,
  max(a.ultima_vista - a.prima_vista)   as giorni_max
from v_ref_angolo_corrente c
join ref_ads a on a.id = c.ref_ad_id
group by c.brand, a.ref_brand_id, c.angolo;

-- ── L'arena: dove vive un angolo ───────────────────────────────────────────
--
-- Un angolo presente fra diretti E indiretti parla del PROBLEMA: è vero per
-- la categoria, e proprio per questo non distingue nessuno. Uno che vive solo
-- fra gli indiretti è un varco: il cliente lo ha già in testa e nella tua
-- categoria non lo dice nessuno. La lettura la fa `arena()` in
-- `reftracker-conti.ts` — qui si contano soltanto le righe.
create or replace view v_ref_arena
with (security_invoker = on) as
select
  c.brand, c.angolo,
  count(distinct a.id) filter (where b.relazione = 'diretto')     as ads_dirette,
  count(distinct a.id) filter (where b.relazione = 'indiretto')   as ads_indirette,
  count(distinct a.id) filter (where b.relazione = 'riferimento') as ads_riferimento,
  count(distinct b.id) filter (where b.relazione = 'diretto')     as brand_diretti,
  count(distinct b.id) filter (where b.relazione = 'indiretto')   as brand_indiretti,
  coalesce(max(a.ultima_vista - a.prima_vista)
           filter (where b.relazione = 'diretto'), 0)             as giorni_max_diretti,
  coalesce(max(a.ultima_vista - a.prima_vista)
           filter (where b.relazione = 'indiretto'), 0)           as giorni_max_indiretti,
  max(a.ultima_vista - a.prima_vista)                             as giorni_max,
  max(c.letta_il)                                                 as letto_il
from v_ref_angolo_corrente c
join ref_ads a    on a.id = c.ref_ad_id
join ref_brands b on b.id = a.ref_brand_id
group by c.brand, c.angolo;

revoke all on v_ref_angolo_corrente, v_ref_arena, v_ref_angoli from anon, authenticated;

-- Rollback:
--   drop view if exists v_ref_arena, v_ref_angolo_corrente;
--   alter table ref_brands drop column if exists relazione, drop column if exists categoria;
--   (e ricreare v_ref_angoli come in 0125)

-- Il quadro di un brand seguito porta anche la sua relazione: senza, la card
-- non puo' dire di che tipo di concorrente sta parlando, e la distinzione
-- resterebbe una colonna che nessuno vede.
drop view if exists v_ref_brand_stato;
create view v_ref_brand_stato
with (security_invoker = on) as
select
  b.id, b.brand, b.nome, b.sito, b.mercato, b.library_url, b.perche, b.attivo,
  b.relazione, b.categoria,
  count(a.id)                                        as ads,
  count(a.id) filter (where a.attiva)                as ads_attive,
  coalesce(max(a.ultima_vista - a.prima_vista), 0)   as giorni_max,
  max(a.ultima_vista)                                as ultima_fotografia,
  count(a.id) filter (where a.id in (select ref_ad_id from ref_letture where struttura is not null)) as ads_lette,
  (max(a.ultima_vista) is null)                      as mai_fotografata
from ref_brands b
left join ref_ads a on a.ref_brand_id = b.id
group by b.id;

revoke all on v_ref_brand_stato from anon, authenticated;
