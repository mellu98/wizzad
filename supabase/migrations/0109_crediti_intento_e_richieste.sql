-- 0109 — L'intenzione di comprare lascia una riga, e le richieste di cambio
-- modo non vivono in una email.
--
-- IL BUCO: cliccare «Ricarica» apriva Whop e non lasciava NIENTE. Se il cliente
-- non finiva il pagamento, o Whop non mandava il webhook, o il prodotto non era
-- mappato in `whop_prodotti`, dalla plancia non si vedeva nulla: non «zero
-- acquisti», proprio nessuna traccia che qualcuno ci avesse provato. Un imbuto
-- senza la prima casella non e' un imbuto, e' un conteggio di successi.
--
-- Ora l'intento si scrive PRIMA di mandare via il cliente, e il pagamento lo
-- chiude. Le due righe restano distinte perche' sono due fatti diversi: uno
-- l'ha fatto il cliente sul nostro sito, l'altro l'ha confermato Whop.
--
-- ROLLBACK:
--   drop view if exists v_credit_funnel;
--   drop table if exists crediti_richieste;
--   alter table credit_orders
--     drop column if exists riferimento, drop column if exists aperto_da,
--     drop column if exists chiuso_il,   drop column if exists chiuso_come;

alter table credit_orders add column if not exists riferimento text;
alter table credit_orders add column if not exists aperto_da   text;
alter table credit_orders add column if not exists chiuso_il   timestamptz;
-- COME l'intento e' stato chiuso, non solo SE. `riferimento` e' una prova
-- (Whop ci ha rimandato il nostro id); `ipotesi` e' un indizio (stesso brand,
-- stesso pacchetto, poco prima). Stessa regola di `matched_by` in Track'em: un
-- abbinamento debole non va mai presentato come certezza.
alter table credit_orders add column if not exists chiuso_come text;

create index if not exists credit_orders_brand_idx on credit_orders (brand, creato_il desc);
create index if not exists credit_orders_riferimento_idx on credit_orders (riferimento) where riferimento is not null;
create index if not exists credit_orders_aperti_idx on credit_orders (brand, pack_slug, creato_il desc) where stato = 'iniziato';

comment on column credit_orders.stato is
  'iniziato = il cliente ha aperto il checkout; pagato = Whop ha confermato; abbandonato = intento chiuso senza pagamento.';

create table if not exists crediti_richieste (
  id          bigserial primary key,
  brand       text not null,
  tipo        text not null,
  stato       text not null default 'aperta',
  nota        text,
  chiesto_da  text,
  chiesto_il  timestamptz not null default now(),
  evaso_da    text,
  evaso_il    timestamptz,
  esito_nota  text
);
-- Una richiesta aperta per volta e per tipo: premere due volte il bottone non
-- deve produrre due righe che il superadmin deve poi confrontare fra loro.
create unique index if not exists crediti_richieste_aperta_uq
  on crediti_richieste (brand, tipo) where stato = 'aperta';
create index if not exists crediti_richieste_idx on crediti_richieste (stato, chiesto_il desc);

alter table crediti_richieste enable row level security;
revoke all on crediti_richieste from anon, authenticated;

-- Tre numeri per pacchetto: quanti hanno aperto il checkout, quanti hanno
-- pagato, quanto e' entrato. Il rapporto fra i primi due e' l'unica cosa che
-- distingue «il prezzo e' fuori scala» da «il pagamento e' rotto» — due
-- problemi diversi con la stessa faccia.
create or replace view v_credit_funnel
with (security_invoker = on) as
select
  o.pack_slug,
  p.nome                                                as nome_pacchetto,
  p.prezzo_eur                                          as prezzo,
  p.valore_eur                                          as valore,
  count(*) filter (where o.stato = 'iniziato')          as aperti,
  count(*) filter (where o.stato = 'pagato')            as pagati,
  count(*) filter (where o.stato = 'abbandonato')       as abbandonati,
  round(sum(o.prezzo_eur) filter (where o.stato = 'pagato'), 2)  as incassato,
  round(sum(o.valore_eur) filter (where o.stato = 'pagato'), 2)  as valore_venduto,
  count(*) filter (where o.stato = 'pagato' and o.chiuso_come = 'ipotesi') as chiusi_per_ipotesi,
  max(o.creato_il)                                      as ultimo
from credit_orders o
left join credit_packs p on p.slug = o.pack_slug
group by o.pack_slug, p.nome, p.prezzo_eur, p.valore_eur;

revoke all on v_credit_funnel from anon, authenticated;
