-- Pagamenti via Whop, e i due modi di pagare la generazione.
--
-- ── I due modi ──────────────────────────────────────────────────────────────
--
--   kie_diretto → il cliente mette la SUA chiave KIE e paga KIE. Noi non
--                 tocchiamo quei soldi: è come funziona oggi.
--   jarvis      → il cliente compra crediti da NOI. Le sue generazioni girano
--                 sul nostro pool e scalano il suo saldo.
--
-- Nel secondo modo il margine ha due leve, e vanno tenute distinte perché si
-- muovono per ragioni diverse:
--
--   1. **sconto in acquisto** — compriamo dal fornitore in blocco e paghiamo
--      meno di 1 € per euro di valore generativo. Sta in `pool_ricariche`;
--   2. **ricarico in vendita** — vendiamo 50 € di valore a 59 €. Sta in
--      `credit_packs`.
--
-- Sommarle in un unico «margine» nasconde quale delle due sta reggendo il
-- conto, quindi le view le tengono separate.
--
-- ── L'unità ─────────────────────────────────────────────────────────────────
--
-- Tutto è in EURO DI VALORE GENERATIVO, non in crediti del fornitore. I
-- crediti KIE cambiano di significato quando il fornitore ritocca il listino,
-- e un saldo che cambia valore da solo è un saldo che non si può promettere a
-- un cliente. `ai_spend` è già in euro: il ledger parla la stessa lingua.
--
-- Rollback:
--   drop view v_crediti_margine, v_pool_stato, v_credit_saldo;
--   drop table whop_eventi, whop_prodotti, pool_ricariche, credit_orders,
--              credit_ledger, credit_packs;
--   alter table accounts drop column crediti_modo, drop column whop_membership_id,
--                        drop column whop_user_id;

alter table accounts add column if not exists crediti_modo text not null default 'kie_diretto';
alter table accounts add column if not exists whop_membership_id text;
alter table accounts add column if not exists whop_user_id text;

create index if not exists idx_accounts_whop on accounts (whop_membership_id)
  where whop_membership_id is not null;

-- ── Il listino dei pacchetti ────────────────────────────────────────────────
create table if not exists credit_packs (
  slug        text primary key,
  nome        text not null,
  descrizione text,
  -- quanto paga il cliente
  prezzo_eur  numeric not null,
  -- quanto valore generativo riceve (bonus compreso)
  valore_eur  numeric not null,
  -- il prodotto Whop che lo vende
  whop_plan_id text,
  attivo      boolean not null default true,
  sort        integer not null default 0,
  creato_il   timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ── Il libro mastro dei crediti ─────────────────────────────────────────────
--
-- Il saldo NON è una colonna: si somma. Un saldo scritto in tabella è un
-- numero che diverge al primo aggiornamento perso, e su un saldo pagato dal
-- cliente divergere significa dovergli dei soldi o rubarglieli.
--
-- `importo_eur` è con segno: positivo accredita, negativo consuma.
create table if not exists credit_ledger (
  id         bigserial primary key,
  brand      text not null,
  -- acquisto | bonus | premio | consumo | rimborso | correzione
  tipo       text not null,
  importo_eur numeric not null,
  -- la generazione che ha consumato: è anche la chiave di idempotenza
  spend_id   bigint,
  order_id   bigint,
  nota       text,
  attore     text,
  creato_il  timestamptz not null default now()
);

-- Una generazione scala il saldo UNA volta. `consolida()` può essere richiamata
-- (il polling è idempotente per costruzione): senza questo indice, un job letto
-- due volte scalerebbe due volte.
create unique index if not exists uq_ledger_spend on credit_ledger (spend_id)
  where spend_id is not null;
create index if not exists idx_ledger_brand on credit_ledger (brand, creato_il desc);

create or replace view v_credit_saldo as
select
  brand,
  sum(importo_eur) filter (where importo_eur > 0) as accreditato,
  -abs(coalesce(sum(importo_eur) filter (where importo_eur < 0), 0)) as consumato,
  sum(importo_eur) as saldo
from credit_ledger
group by brand;

-- ── Gli ordini ──────────────────────────────────────────────────────────────
create table if not exists credit_orders (
  id           bigserial primary key,
  brand        text not null,
  pack_slug    text references credit_packs(slug) on delete set null,
  prezzo_eur   numeric not null,
  valore_eur   numeric not null,
  -- whop | manuale | premio
  provider     text not null default 'whop',
  -- l'id del pagamento dal provider: chiave naturale, l'ingestione è idempotente
  provider_ref text,
  stato        text not null default 'pagato',
  nota         text,
  creato_il    timestamptz not null default now()
);

create unique index if not exists uq_order_provider_ref on credit_orders (provider, provider_ref)
  where provider_ref is not null;
create index if not exists idx_orders_brand on credit_orders (brand, creato_il desc);

-- ── Il pool: quanto abbiamo comprato e a che prezzo ─────────────────────────
--
-- Una riga per ogni ricarica fatta a mano sull'account del fornitore. Il
-- prezzo unitario NON è una colonna: è pagato / valore, e cambia a ogni
-- ricarica perché lo sconto di volume cambia.
create table if not exists pool_ricariche (
  id          bigserial primary key,
  fornitore   text not null default 'kie',
  -- quanto abbiamo pagato davvero
  pagato_eur  numeric not null,
  -- quanto valore generativo abbiamo ottenuto
  valore_eur  numeric not null,
  nota        text,
  attore      text,
  fatta_il    date not null default current_date,
  creato_il   timestamptz not null default now()
);

create or replace view v_pool_stato as
with acquisto as (
  select
    fornitore,
    sum(pagato_eur) as pagato,
    sum(valore_eur) as comprato,
    case when sum(valore_eur) > 0 then sum(pagato_eur) / sum(valore_eur) else null end as costo_unitario
  from pool_ricariche
  group by fornitore
),
erogato as (
  -- Quanto valore è uscito dal pool: il consumo degli account in modo jarvis.
  -- Chi usa la propria chiave KIE non tocca il nostro pool.
  select -coalesce(sum(l.importo_eur), 0) as valore
  from credit_ledger l
  where l.tipo = 'consumo'
)
select
  a.fornitore,
  a.pagato,
  a.comprato,
  a.costo_unitario,
  e.valore                       as erogato,
  a.comprato - e.valore          as residuo,
  a.costo_unitario * e.valore    as costo_erogato
from acquisto a cross join erogato e;

-- Il margine, con le due leve separate.
create or replace view v_crediti_margine as
with vendita as (
  select
    coalesce(sum(prezzo_eur), 0) as incassato,
    coalesce(sum(valore_eur), 0) as valore_venduto
  from credit_orders where stato = 'pagato'
),
pool as (select costo_unitario, erogato, costo_erogato from v_pool_stato limit 1)
select
  v.incassato,
  v.valore_venduto,
  -- quanto costerebbe a noi tutto il valore venduto, al prezzo medio del pool
  p.costo_unitario,
  p.costo_unitario * v.valore_venduto           as costo_del_venduto,
  v.incassato - p.costo_unitario * v.valore_venduto as margine_teorico,
  -- il ricarico in vendita, isolato: quanto sopra il valore facciale
  case when v.valore_venduto > 0 then v.incassato / v.valore_venduto else null end as ricarico,
  -- lo sconto in acquisto, isolato
  case when p.costo_unitario is not null then 1 - p.costo_unitario else null end as sconto_acquisto,
  p.erogato,
  p.costo_erogato
from vendita v cross join pool p;

-- ── Whop ────────────────────────────────────────────────────────────────────
--
-- La mappa fra quello che vendi su Whop e quello che il sistema deve fare.
-- Sta in tabella e non nel codice: aggiungere un prodotto su Whop non deve
-- essere un deploy.
create table if not exists whop_prodotti (
  whop_id    text primary key,
  -- abbonamento | crediti
  tipo       text not null,
  -- lo slug del piano (billing_plans) o del pacchetto (credit_packs)
  target     text not null,
  nota       text,
  creato_il  timestamptz not null default now()
);

-- Whop consegna almeno una volta: lo stesso evento può arrivare due volte.
-- `webhook-id` è la chiave di deduplica, e la riga resta come traccia di cosa
-- è arrivato davvero — anche quando non sapevamo cosa farne.
create table if not exists whop_eventi (
  webhook_id text primary key,
  tipo       text not null,
  payload    jsonb,
  esito      text not null default 'ricevuto',
  errore     text,
  brand      text,
  ricevuto_il timestamptz not null default now()
);

create index if not exists idx_whop_eventi on whop_eventi (ricevuto_il desc);

-- ── Pacchetti di partenza ───────────────────────────────────────────────────
--
-- Il ricarico è dichiarato nei numeri, non nascosto: 50 € di valore a 59 € è
-- un ricarico del 18%. Sommato a uno sconto di acquisto del 20% fa un margine
-- lordo del 32% su ogni euro generato.
insert into credit_packs (slug, nome, descrizione, prezzo_eur, valore_eur, sort)
values
  ('starter', 'Ricarica 25',  '25 € di generazione.',                    29,  25,  10),
  ('media',   'Ricarica 50',  '50 € di generazione.',                    59,  50,  20),
  ('grande',  'Ricarica 100', '100 € di generazione, più 10 in regalo.', 109, 110, 30),
  ('pro',     'Ricarica 250', '250 € di generazione, più 40 in regalo.', 259, 290, 40)
on conflict (slug) do nothing;
