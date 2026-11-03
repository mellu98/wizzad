-- Ricalcolo degli stati COD dagli eventi WiDrop, con la traduzione giusta.
--
-- Perché. Misurato sui 17.840 eventi veri (5/07–28/10/2026, circa 80 ordini):
--   - CLOSED valeva «consegnato», ma arriva subito dopo NEW, prima che il
--     pacco sia dato a BRT: è l'ordine CONFERMATO. Ordini mai partiti
--     diventavano fatturato, e i «in viaggio» arrivati dopo venivano respinti
--     (1.197 eventi su 12 ordini);
--   - RITIRATA arriva prima di PARTITA: è il ritiro del corriere in magazzino;
--   - WiDrop rimanda lo stesso stato decine di volte, e ogni ripetizione
--     spostava cod_status_at all'ultima volta invece della prima;
--   - un RIFIUTA era «annullato», cioè senza spedizione: il pacco invece è
--     partito e torna indietro. Ora è un reso (decisione del CEO, 3/11/2026),
--     con la spedizione e il rientro di cost_rules.
-- Le regole stanno in dashboard/lib/widrop-stati.ts. La tabella `traduzione`
-- qui sotto è la stessa traduzione, stato per stato, per gli stati arrivati
-- davvero: scripts/prova-widrop-stati.ts controlla ogni riga contro la
-- funzione. Il rigioco è stato provato su un Postgres di prova (PGlite)
-- contro rigiocaStoria(), con nove storie prese dai dati veri.
--
-- Come si rigioca la storia di un pacco (le regole del webhook, da zero):
--   - se c'è almeno un esito (consegnato, reso, annullato) vale l'ULTIMO;
--   - altrimenti vale il passo più avanti raggiunto (attesa < viaggio < giacenza);
--   - la data è la prima volta che quello stato è stato detto.
--
-- Tre passi, UNO ALLA VOLTA nell'editor SQL di Supabase (selezionare il
-- blocco e premere Run). Prima va applicata la migration 0163.
--   1.  ANTEPRIMA — non scrive niente: quanti ordini cambiano e quanto
--       fatturato si sposta. 1b li elenca uno per uno.
--   2.  APPLICA — copia ogni ordine toccato in widrop_ricalcolo_backup, poi
--       riscrive ordini ed eventi. Un'istruzione sola: o tutto o niente.
--   3.  ROLLBACK — rimette gli ordini com'erano prima del primo ricalcolo.


-- ── 1. ANTEPRIMA ─────────────────────────────────────────────────────────
with traduzione(raw, stato) as (values
  ('NEW', 'pending'),
  ('WORKING', 'pending'),
  ('CLOSED', 'pending'),
  ('CANCELED', 'cancelled'),
  ('DATI SPEDIZ. TRASMESSI A BRT', 'shipped'),
  ('RITIRATA', 'shipped'),
  ('PARTITA', 'shipped'),
  ('ARRIVATA IN FILIALE', 'shipped'),
  ('DA CONSEGNARE', 'shipped'),
  ('IN CONSEGNA', 'shipped'),
  ('DESTIN.ASSENTE:LASCIATO AVVISO', 'shipped'),
  ('ASSENTE DOPO LASCIATO AVVISO', 'shipped'),
  ('RIMANDA LA CONSEGNA', 'shipped'),
  ('DESTINATARIO CHIUSO', 'shipped'),
  ('CHIUSO PER TURNO', 'shipped'),
  ('CHIESTA CONSEGNA ALTRO INDIR.', 'shipped'),
  ('CAUSA FORZA MAGGIORE', 'shipped'),
  ('SCIOPERO', 'shipped'),
  ('DESTINATAR.SCONOSC./INCOMPLETO', 'shipped'),
  ('INDIRIZ.INESISTENTE/INCOMPLETO', 'shipped'),
  ('NO_SHOW', 'giacenza'),
  ('CONSEGNATA', 'delivered'),
  ('RIFIUTA SENZA MOTIVAZIONE', 'returned'),
  ('RIFIUTA:MERCE NON ORDINATA', 'returned'),
  ('RIFIUTA:NON RICEVE C/ASSEGNO', 'returned'),
  ('RESO MITTENTE', 'returned')
),
-- <rigioco>
ev as (
  select e.id, e.order_ref, e.received_at, t.stato,
         t.stato in ('delivered', 'returned', 'cancelled') as esito,
         case t.stato when 'pending' then 0 when 'shipped' then 1 when 'giacenza' then 2 else 3 end as passo
  from widrop_events e
  join traduzione t on t.raw = upper(trim(e.raw_status))
  where e.brand = 'onyx' and e.order_ref is not null
),
finale as (
  select distinct on (order_ref) order_ref, stato
  from ev
  order by order_ref, esito desc,
           case when esito then received_at end desc nulls last,
           passo desc, id desc
),
altro as (
  select f.order_ref, max(ev.received_at) as ultimo_altro_esito
  from finale f
  join ev on ev.order_ref = f.order_ref and ev.esito and ev.stato <> f.stato
  group by f.order_ref
),
quando as (
  select f.order_ref, f.stato, min(ev.received_at) as dal
  from finale f
  join ev on ev.order_ref = f.order_ref and ev.stato = f.stato
  left join altro a on a.order_ref = f.order_ref
  where ev.received_at > coalesce(a.ultimo_altro_esito, '-infinity'::timestamptz)
  group by f.order_ref, f.stato
),
ultimo as (
  select order_ref, max(received_at) as sentito from ev group by order_ref
),
ordine as (
  -- due pacchi sullo stesso ordine (una rispedizione): vale quello sentito per ultimo
  select distinct on (o.id) o.id, o.order_number, o.gross_total,
         o.cod_status as prima, o.cod_status_at as prima_dal,
         q.stato as dopo, q.dal as dopo_dal
  from quando q
  join ultimo u on u.order_ref = q.order_ref
  join widrop_order_map m on m.widrop_id = q.order_ref and m.brand = 'onyx'
  join orders o on o.shopify_id = m.shopify_id and o.brand = 'onyx' and o.channel = 'cod'
  order by o.id, u.sentito desc
)
-- </rigioco>
select coalesce(prima, '(vuoto)') as stato_oggi,
       dopo                       as stato_ricalcolato,
       count(*)                   as ordini,
       sum(gross_total)           as importo,
       count(*) filter (where prima is not distinct from dopo
                          and prima_dal is distinct from dopo_dal) as cambia_solo_la_data
from ordine
group by 1, 2
order by (coalesce(prima, '(vuoto)') = dopo), 3 desc;


-- ── 1b. ANTEPRIMA, ORDINE PER ORDINE ─────────────────────────────────────
with traduzione(raw, stato) as (values
  ('NEW', 'pending'),
  ('WORKING', 'pending'),
  ('CLOSED', 'pending'),
  ('CANCELED', 'cancelled'),
  ('DATI SPEDIZ. TRASMESSI A BRT', 'shipped'),
  ('RITIRATA', 'shipped'),
  ('PARTITA', 'shipped'),
  ('ARRIVATA IN FILIALE', 'shipped'),
  ('DA CONSEGNARE', 'shipped'),
  ('IN CONSEGNA', 'shipped'),
  ('DESTIN.ASSENTE:LASCIATO AVVISO', 'shipped'),
  ('ASSENTE DOPO LASCIATO AVVISO', 'shipped'),
  ('RIMANDA LA CONSEGNA', 'shipped'),
  ('DESTINATARIO CHIUSO', 'shipped'),
  ('CHIUSO PER TURNO', 'shipped'),
  ('CHIESTA CONSEGNA ALTRO INDIR.', 'shipped'),
  ('CAUSA FORZA MAGGIORE', 'shipped'),
  ('SCIOPERO', 'shipped'),
  ('DESTINATAR.SCONOSC./INCOMPLETO', 'shipped'),
  ('INDIRIZ.INESISTENTE/INCOMPLETO', 'shipped'),
  ('NO_SHOW', 'giacenza'),
  ('CONSEGNATA', 'delivered'),
  ('RIFIUTA SENZA MOTIVAZIONE', 'returned'),
  ('RIFIUTA:MERCE NON ORDINATA', 'returned'),
  ('RIFIUTA:NON RICEVE C/ASSEGNO', 'returned'),
  ('RESO MITTENTE', 'returned')
),
-- <rigioco>
ev as (
  select e.id, e.order_ref, e.received_at, t.stato,
         t.stato in ('delivered', 'returned', 'cancelled') as esito,
         case t.stato when 'pending' then 0 when 'shipped' then 1 when 'giacenza' then 2 else 3 end as passo
  from widrop_events e
  join traduzione t on t.raw = upper(trim(e.raw_status))
  where e.brand = 'onyx' and e.order_ref is not null
),
finale as (
  select distinct on (order_ref) order_ref, stato
  from ev
  order by order_ref, esito desc,
           case when esito then received_at end desc nulls last,
           passo desc, id desc
),
altro as (
  select f.order_ref, max(ev.received_at) as ultimo_altro_esito
  from finale f
  join ev on ev.order_ref = f.order_ref and ev.esito and ev.stato <> f.stato
  group by f.order_ref
),
quando as (
  select f.order_ref, f.stato, min(ev.received_at) as dal
  from finale f
  join ev on ev.order_ref = f.order_ref and ev.stato = f.stato
  left join altro a on a.order_ref = f.order_ref
  where ev.received_at > coalesce(a.ultimo_altro_esito, '-infinity'::timestamptz)
  group by f.order_ref, f.stato
),
ultimo as (
  select order_ref, max(received_at) as sentito from ev group by order_ref
),
ordine as (
  -- due pacchi sullo stesso ordine (una rispedizione): vale quello sentito per ultimo
  select distinct on (o.id) o.id, o.order_number, o.gross_total,
         o.cod_status as prima, o.cod_status_at as prima_dal,
         q.stato as dopo, q.dal as dopo_dal
  from quando q
  join ultimo u on u.order_ref = q.order_ref
  join widrop_order_map m on m.widrop_id = q.order_ref and m.brand = 'onyx'
  join orders o on o.shopify_id = m.shopify_id and o.brand = 'onyx' and o.channel = 'cod'
  order by o.id, u.sentito desc
)
-- </rigioco>
select order_number,
       prima           as stato_oggi,
       dopo            as stato_ricalcolato,
       gross_total     as importo,
       prima_dal::date as data_oggi,
       dopo_dal::date  as data_ricalcolata
from ordine
where prima is distinct from dopo
order by (prima = 'delivered') desc, order_number;


-- ── 2. APPLICA ───────────────────────────────────────────────────────────
with traduzione(raw, stato) as (values
  ('NEW', 'pending'),
  ('WORKING', 'pending'),
  ('CLOSED', 'pending'),
  ('CANCELED', 'cancelled'),
  ('DATI SPEDIZ. TRASMESSI A BRT', 'shipped'),
  ('RITIRATA', 'shipped'),
  ('PARTITA', 'shipped'),
  ('ARRIVATA IN FILIALE', 'shipped'),
  ('DA CONSEGNARE', 'shipped'),
  ('IN CONSEGNA', 'shipped'),
  ('DESTIN.ASSENTE:LASCIATO AVVISO', 'shipped'),
  ('ASSENTE DOPO LASCIATO AVVISO', 'shipped'),
  ('RIMANDA LA CONSEGNA', 'shipped'),
  ('DESTINATARIO CHIUSO', 'shipped'),
  ('CHIUSO PER TURNO', 'shipped'),
  ('CHIESTA CONSEGNA ALTRO INDIR.', 'shipped'),
  ('CAUSA FORZA MAGGIORE', 'shipped'),
  ('SCIOPERO', 'shipped'),
  ('DESTINATAR.SCONOSC./INCOMPLETO', 'shipped'),
  ('INDIRIZ.INESISTENTE/INCOMPLETO', 'shipped'),
  ('NO_SHOW', 'giacenza'),
  ('CONSEGNATA', 'delivered'),
  ('RIFIUTA SENZA MOTIVAZIONE', 'returned'),
  ('RIFIUTA:MERCE NON ORDINATA', 'returned'),
  ('RIFIUTA:NON RICEVE C/ASSEGNO', 'returned'),
  ('RESO MITTENTE', 'returned')
),
-- <rigioco>
ev as (
  select e.id, e.order_ref, e.received_at, t.stato,
         t.stato in ('delivered', 'returned', 'cancelled') as esito,
         case t.stato when 'pending' then 0 when 'shipped' then 1 when 'giacenza' then 2 else 3 end as passo
  from widrop_events e
  join traduzione t on t.raw = upper(trim(e.raw_status))
  where e.brand = 'onyx' and e.order_ref is not null
),
finale as (
  select distinct on (order_ref) order_ref, stato
  from ev
  order by order_ref, esito desc,
           case when esito then received_at end desc nulls last,
           passo desc, id desc
),
altro as (
  select f.order_ref, max(ev.received_at) as ultimo_altro_esito
  from finale f
  join ev on ev.order_ref = f.order_ref and ev.esito and ev.stato <> f.stato
  group by f.order_ref
),
quando as (
  select f.order_ref, f.stato, min(ev.received_at) as dal
  from finale f
  join ev on ev.order_ref = f.order_ref and ev.stato = f.stato
  left join altro a on a.order_ref = f.order_ref
  where ev.received_at > coalesce(a.ultimo_altro_esito, '-infinity'::timestamptz)
  group by f.order_ref, f.stato
),
ultimo as (
  select order_ref, max(received_at) as sentito from ev group by order_ref
),
ordine as (
  -- due pacchi sullo stesso ordine (una rispedizione): vale quello sentito per ultimo
  select distinct on (o.id) o.id, o.order_number, o.gross_total,
         o.cod_status as prima, o.cod_status_at as prima_dal,
         q.stato as dopo, q.dal as dopo_dal
  from quando q
  join ultimo u on u.order_ref = q.order_ref
  join widrop_order_map m on m.widrop_id = q.order_ref and m.brand = 'onyx'
  join orders o on o.shopify_id = m.shopify_id and o.brand = 'onyx' and o.channel = 'cod'
  order by o.id, u.sentito desc
),
-- </rigioco>
cambia as (
  select * from ordine
  where prima is distinct from dopo or prima_dal is distinct from dopo_dal
),
copia as (
  insert into widrop_ricalcolo_backup (brand, order_id, cod_status, cod_status_at, nuovo_status, nuovo_status_at)
  select 'onyx', id, prima, prima_dal, dopo, dopo_dal from cambia
  returning order_id
),
eventi as (
  -- la traduzione salvata sugli eventi la leggono le date di consegna
  -- (v_widrop_event_dates): un CLOSED rimasto «delivered» lì farebbe nascere
  -- la consegna alla conferma
  update widrop_events e set mapped_status = t.stato
  from traduzione t
  where e.brand = 'onyx' and t.raw = upper(trim(e.raw_status))
    and e.mapped_status is distinct from t.stato
  returning e.id
)
update orders o
set cod_status = c.dopo, cod_status_at = c.dopo_dal, updated_at = now()
from cambia c
where o.id = c.id and o.id in (select order_id from copia)
returning o.order_number, c.prima as era, c.dopo as ora, o.gross_total as importo,
          (select count(*) from eventi) as eventi_ritradotti;


-- ── 3. ROLLBACK ──────────────────────────────────────────────────────────
-- Rimette gli ordini com'erano prima del PRIMO ricalcolo (la copia più
-- vecchia di ogni ordine). La traduzione sugli eventi non torna indietro:
-- era quella sbagliata.
update orders o
set cod_status = b.cod_status, cod_status_at = b.cod_status_at, updated_at = now()
from (
  select distinct on (order_id) order_id, cod_status, cod_status_at, nuovo_status
  from widrop_ricalcolo_backup
  where brand = 'onyx'
  order by order_id, fatto_il asc, id asc
) b
where o.id = b.order_id and o.brand = 'onyx'
returning o.order_number, b.nuovo_status as era, b.cod_status as torna;
