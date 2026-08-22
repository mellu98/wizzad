-- 0108 — `actual` deve significare UNA cosa: costo confermato dal fornitore.
--
-- COSA E' STATO TROVATO, guardando i dati invece di leggere il codice:
--
--   select count(*) from ai_spend where status='settled' and actual is not null;
--   → 73, e TUTTE E 73 portano la nota «consolidata la stima».
--
-- Nel database non esisteva un solo costo confermato dal fornitore. `consolida()`
-- riceveva un numero e chi la chiamava, non avendo il costo vero, gli passava
-- la STIMA con una nota che lo dichiarava. La nota c'era; nessuna query la
-- legge. Il risultato e' che /admin/utilizzo sommava 15,75 € di prenotazioni
-- presentandole come spesa reale, e ogni prezzo costruito su quel numero
-- sarebbe nato sbagliato.
--
-- Il numero non si perde: `reserved` lo tiene, ed e' li' che deve stare.
--
-- DUE CORREZIONI ALLA VISTA:
--
-- 1. I CREDITI VENGONO PRIMA di `actual`. Sono l'unita' che il fornitore
--    dichiara davvero: moltiplicati per un prezzo con validita' danno un costo
--    verificabile contro la fattura. `actual` viene dopo, e solo quando esiste.
--
-- 2. `a_vuoto` era esposto alla LOGICA A TRE VALORI. Per una spesa senza job
--    (`j.status` NULL) `s.status='released' or j.status='error'` vale NULL, non
--    false: quelle righe sparivano da ENTRAMBI i conteggi — ne' riuscite ne'
--    fallite — e il loro costo svaniva dal totale senza che niente lo dicesse.
--    Dieci righe. Un costo che non compare da nessuna parte e' peggio di un
--    costo sbagliato, perche' il secondo si vede.
--
-- ROLLBACK: non c'e' modo di distinguere a posteriori le righe azzerate da
-- quelle nate senza `actual`, ma non serve: la stima e' rimasta in `reserved`
-- e la nota dice cosa e' successo. Per tornare alla vista di prima, riapplica
-- il blocco `create or replace view v_costo_generazione` di 0107.

update ai_spend
set actual = null,
    note = coalesce(note, '') || ' [0107: actual azzerato — era la stima ricopiata, non una conferma del fornitore. La stima resta in reserved.]'
where status = 'settled'
  and actual is not null
  and note ilike '%consolidata la stima%';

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
  coalesce(s.status = 'released' or j.status = 'error', false) as a_vuoto,
  (j.output->>'crediti')::numeric   as crediti,
  s.reserved,
  s.actual,
  p.prezzo_eur                      as prezzo_unitario,
  case
    when (j.output->>'crediti')::numeric > 0 and p.prezzo_eur is not null
      then round((j.output->>'crediti')::numeric * p.prezzo_eur, 5)
    when s.actual is not null and s.actual > 0 then s.actual
    when s.status = 'released' and (j.output->>'crediti')::numeric is null then 0
    else s.reserved
  end                               as costo_eur,
  case
    when (j.output->>'crediti')::numeric > 0 and p.prezzo_eur is not null then 'listino'
    when s.actual is not null and s.actual > 0 then 'fornitore'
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

-- Il prezzo di partenza, dalla fattura KIE: 5 $ per 1.000 crediti e 50 $ per
-- 10.000 — stesso prezzo unitario sui due tagli. Il cambio 1,10 viene da
-- `billing_valute`, il catalogo manuale del superadmin: un tasso live
-- renderebbe il costo di ieri diverso domani, e non piu' verificabile contro
-- la fattura.
insert into listino_fornitori (fornitore, unita, prezzo_eur, valuta_origine, prezzo_origine, cambio, valid_from, fonte, nota)
select 'kie', 'credito', round(0.005 / 1.10, 8), 'USD', 0.005, 1.10,
  (select min(day) from ai_spend),
  'fattura KIE: 5 $ per 1.000 crediti e 50 $ per 10.000 — stesso prezzo unitario su entrambi i tagli',
  'Cambio 1,10 da billing_valute (catalogo manuale), non da un tasso live.'
where not exists (select 1 from listino_fornitori where fornitore='kie' and unita='credito');
