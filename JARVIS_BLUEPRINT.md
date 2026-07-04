# JARVIS — Blueprint del progetto

Sistema personale di tracking P&L per store DTC (ONYX + altri brand Honex).
Copre carta E contrassegno (COD), inclusi annullati e **giacenze come costo reale**.

Questo file è il brief da dare a Claude Code. Contiene: principi, struttura repo,
schema DB completo, logica di ingestione, e le regole per mantenerlo modificabile
con manutenzione quasi zero.

---

## 1. Principi di design (NON derogabili)

1. **Config over code.** Nessun costo hardcodato negli script. Tutti i costi
   (shipping COD, fee, giacenza, COGS, fee Shopify) vivono nella tabella
   `cost_rules` con validità temporale. Cambiare un costo = inserire una riga
   SQL, senza toccare codice né ricalcolare lo storico.
2. **Il P&L è una VIEW, non una tabella.** Nessun numero calcolato viene
   salvato: viene sempre derivato dai dati grezzi. Zero rischio di dati
   disallineati, zero job di ricalcolo da mantenere.
3. **Ingestione idempotente.** Ogni script fa UPSERT su chiavi naturali
   (order_id, data+account). Puoi rilanciare qualsiasi import 10 volte senza
   duplicati. Questo elimina il 90% della manutenzione.
4. **Fallback CSV sempre disponibile.** Per ogni fonte (WiDrop, CodFacile) se
   l'API non c'è o si rompe, esiste uno script che importa il loro export CSV.
   Il sistema non muore mai per colpa di un fornitore.
5. **Multi-brand nativo.** Ogni riga ha `brand`. Aggiungere REMify, QUETUM ecc.
   = aggiungere una riga in `brands`, non un nuovo progetto.

---

## 2. Struttura repo

```
jarvis/
├── CLAUDE.md                  # istruzioni permanenti per Claude Code (sotto)
├── .env.example               # SHOPIFY_*, META_*, SUPABASE_* (mai committare .env)
├── supabase/
│   ├── migrations/            # schema versionato, un file per modifica
│   │   └── 0001_init.sql
│   └── functions/             # Edge Functions (cron + webhook)
│       ├── shopify-webhook/   # riceve ordini in tempo reale
│       └── daily-sync/        # cron 06:00 → Meta spend + esiti COD
├── ingest/
│   ├── shopify.ts             # backfill/riparazione ordini via Admin API
│   ├── meta.ts                # spesa giornaliera per account/campagna
│   ├── codfacile.ts           # esiti COD (API se c'è, altrimenti CSV)
│   └── widrop.ts              # costi fulfillment (API se c'è, altrimenti CSV)
├── import/                    # cartella drop: ci butti dentro i CSV, lo script li mangia
├── lib/
│   ├── db.ts                  # client Supabase + helper upsert generico
│   └── config.ts              # lettura env, mapping brand→account
└── scripts/
    ├── backfill.ts            # ricostruzione storico da data X
    └── import-csv.ts          # parser CSV WiDrop/CodFacile → upsert
```

---

## 3. Schema database (migration 0001)

```sql
-- ============ ANAGRAFICHE ============

create table brands (
  id          text primary key,          -- 'onyx', 'quetum', 'remify'...
  name        text not null,
  shopify_domain text,
  meta_account_id text
);

create table products (
  id          bigserial primary key,
  brand       text references brands(id),
  sku         text not null,
  name        text,
  unique (brand, sku)
);

-- COGS con validità temporale: se WiDrop cambia prezzo, inserisci nuova riga
create table product_costs (
  id          bigserial primary key,
  product_id  bigint references products(id),
  cogs        numeric not null,          -- costo prodotto unitario
  valid_from  date not null,
  unique (product_id, valid_from)
);

-- ============ IL CUORE: REGOLE DI COSTO ============
-- Tutti i costi parametrici vivono qui. Modificabili a piacimento via SQL.

create table cost_rules (
  id          bigserial primary key,
  brand       text references brands(id),   -- null = vale per tutti i brand
  cost_type   text not null,                -- vedi elenco sotto
  amount      numeric,                      -- valore fisso in €
  percent     numeric,                      -- oppure % (es. fee shopify)
  valid_from  date not null,
  note        text
);

-- cost_type previsti (estendibili liberamente):
--   'shipping_cod'      spedizione ordine COD
--   'shipping_card'     spedizione ordine carta
--   'fee_cod'           fee CodFacile per ordine
--   'fee_shopify_pct'   fee Shopify % su transato carta
--   'fee_shopify_fix'   fee Shopify fissa per transazione
--   'giacenza'          costo giacenza per ordine non consegnato ★
--   'reso'              costo gestione reso
--   'cancellazione'     eventuale costo su annullato

-- ============ DATI GREZZI ============

create table orders (
  id            bigserial primary key,
  brand         text references brands(id) not null,
  shopify_id    text unique not null,      -- chiave di idempotenza
  order_number  text,
  created_at    timestamptz not null,
  channel       text not null check (channel in ('card','cod')),
  gross_total   numeric not null,          -- incasso lordo
  items         jsonb,                     -- [{sku, qty, price}]
  -- ciclo di vita COD (aggiornato da CodFacile/WiDrop):
  cod_status    text check (cod_status in
                  ('pending','shipped','delivered','cancelled','giacenza','returned')),
  cod_status_at timestamptz,
  updated_at    timestamptz default now()
);
create index on orders (brand, created_at);
create index on orders (cod_status);

create table ad_spend_daily (
  id          bigserial primary key,
  brand       text references brands(id) not null,
  date        date not null,
  account_id  text not null,
  campaign_id text default '_all',
  spend       numeric not null,
  unique (brand, date, account_id, campaign_id)  -- chiave di idempotenza
);

-- costi una tantum o ricorrenti manuali: tool, creativi, abbonamenti, UGC...
create table manual_costs (
  id          bigserial primary key,
  brand       text references brands(id),   -- null = costo generale
  date        date not null,
  category    text not null,                -- 'tool','creative','subscription'...
  amount      numeric not null,
  note        text
);
```

### Funzione di lookup costi (usata dalle view)

```sql
-- restituisce la regola di costo valida per brand+tipo a una certa data
create or replace function get_cost(p_brand text, p_type text, p_date date)
returns numeric language sql stable as $$
  select coalesce(amount, 0)
  from cost_rules
  where cost_type = p_type
    and (brand = p_brand or brand is null)
    and valid_from <= p_date
  order by (brand is not null) desc, valid_from desc
  limit 1
$$;
```

### View P&L giornaliero (lo trasforma nel tuo foglio Google, ma automatico)

```sql
create or replace view v_daily_pnl as
with o as (
  select
    brand,
    created_at::date as date,
    count(*) filter (where channel='card')                         as orders_card,
    count(*) filter (where channel='cod')                          as orders_cod,
    count(*) filter (where channel='cod' and cod_status='cancelled') as cod_cancelled,
    count(*) filter (where channel='cod' and cod_status='giacenza')  as cod_giacenze,
    count(*) filter (where channel='cod' and cod_status='delivered') as cod_delivered,
    -- incasso reale: carta sempre, COD solo se consegnato
    sum(gross_total) filter (where channel='card')                   as revenue_card,
    sum(gross_total) filter (where channel='cod'
                             and cod_status='delivered')             as revenue_cod,
    -- costi parametrici da cost_rules
    sum(get_cost(brand,'shipping_card',created_at::date))
        filter (where channel='card')                                as ship_card,
    sum(get_cost(brand,'shipping_cod',created_at::date))
        filter (where channel='cod' and cod_status in
                ('shipped','delivered','giacenza','returned'))       as ship_cod,
    sum(get_cost(brand,'giacenza',created_at::date))
        filter (where cod_status='giacenza')                         as cost_giacenze,
    sum(get_cost(brand,'fee_cod',created_at::date))
        filter (where channel='cod' and cod_status='delivered')      as fee_cod,
    sum(gross_total * get_cost(brand,'fee_shopify_pct',created_at::date)/100
        + get_cost(brand,'fee_shopify_fix',created_at::date))
        filter (where channel='card')                                as fee_shopify
  from orders
  group by brand, created_at::date
),
a as (
  select brand, date, sum(spend) as ad_spend
  from ad_spend_daily group by brand, date
),
m as (
  select brand, date, sum(amount) as manual
  from manual_costs group by brand, date
)
select
  coalesce(o.brand, a.brand, m.brand)  as brand,
  coalesce(o.date, a.date, m.date)     as date,
  o.orders_card, o.orders_cod, o.cod_delivered, o.cod_cancelled, o.cod_giacenze,
  coalesce(o.revenue_card,0) + coalesce(o.revenue_cod,0)          as revenue,
  coalesce(a.ad_spend,0)                                          as ad_spend,
  coalesce(o.ship_card,0)+coalesce(o.ship_cod,0)                  as shipping,
  coalesce(o.cost_giacenze,0)                                     as giacenze_cost,
  coalesce(o.fee_cod,0)+coalesce(o.fee_shopify,0)                 as fees,
  coalesce(m.manual,0)                                            as manual_costs,
  coalesce(o.revenue_card,0)+coalesce(o.revenue_cod,0)
    - coalesce(a.ad_spend,0)
    - coalesce(o.ship_card,0)-coalesce(o.ship_cod,0)
    - coalesce(o.cost_giacenze,0)
    - coalesce(o.fee_cod,0)-coalesce(o.fee_shopify,0)
    - coalesce(m.manual,0)                                        as net_profit
from o
full join a using (brand, date)
full join m using (brand, date);

-- View mensile: banale aggregazione della giornaliera
create or replace view v_monthly_pnl as
select brand, date_trunc('month', date)::date as month,
       sum(revenue) as revenue, sum(ad_spend) as ad_spend,
       sum(shipping) as shipping, sum(giacenze_cost) as giacenze_cost,
       sum(fees) as fees, sum(manual_costs) as manual_costs,
       sum(net_profit) as net_profit
from v_daily_pnl group by 1, 2;
```

> Nota COGS: aggiungibile alla view in un secondo momento facendo unnest di
> `orders.items` e join su `product_costs`. Tenerlo come step 2 per non
> bloccare il go-live.

---

## 4. Ingestione dati

### Shopify (tempo reale, zero manutenzione)
- Edge Function `shopify-webhook`: riceve `orders/create` e `orders/updated`,
  fa upsert su `orders` usando `shopify_id`. Distingue `channel`: gateway COD
  → 'cod', altrimenti 'card'.
- `ingest/shopify.ts`: backfill via Admin API (GraphQL, paginato) per
  ricostruire lo storico o riparare buchi. Idempotente.

### Meta Ads (cron giornaliero)
- Edge Function `daily-sync` (cron 06:00): per ogni brand con
  `meta_account_id`, chiama Insights API livello account
  (`spend`, breakdown giorno) per ieri e i 3 giorni precedenti
  (Meta corregge la spesa retroattivamente → riscrivere sempre gli ultimi
  3 giorni, l'upsert su chiave unica gestisce tutto).
- Setup: app Meta in dev mode + System User token (senza scadenza) da
  Business Manager. Nessuna app review necessaria per i propri account.

### CodFacile / WiDrop (esiti COD e giacenze)
- **Se hanno API/webhook**: `daily-sync` aggiorna `cod_status` +
  `cod_status_at` sugli ordini (match su order_number o tracking).
- **Se non hanno API**: `scripts/import-csv.ts` legge tutti i file in
  `import/`, riconosce il formato (colonne WiDrop vs CodFacile), aggiorna gli
  stati, sposta i file processati in `import/done/`. Routine: scarichi
  l'export 1-2 volte a settimana, lo butti nella cartella, lanci lo script
  (o lo fa un cron). Brutale ma indistruttibile.

### Costi manuali
- Nessuna UI necessaria: insert via Claude + MCP Supabase
  ("segna 89€ di abbonamento PageFly su ONYX oggi") o SQL editor.

---

## 5. Interfaccia = Claude via MCP Supabase

Nessuna dashboard nella v1. Interrogazione via chat con il connettore
Supabase già collegato:
- "P&L di ieri per ONYX" → `select * from v_daily_pnl where ...`
- "quante giacenze questo mese e quanto mi sono costate?"
- "margine netto maggio vs aprile per brand"

Le view sono l'API: Claude non deve mai fare calcoli, solo leggere.
Dashboard visiva (Lovable sopra le stesse view) = eventuale fase 2.

---

## 6. Contenuto di CLAUDE.md (da mettere nel repo)

```markdown
# Jarvis — regole per Claude Code

## Cos'è
Tracker P&L multi-brand per store DTC italiani (carta + contrassegno/COD).
Supabase = unica fonte di verità. Il P&L è calcolato SOLO dalle view.

## Regole ferree
1. MAI hardcodare un costo. I costi stanno in `cost_rules` (con valid_from).
2. MAI scrivere valori calcolati in tabella. Nuove metriche = nuove view.
3. Ogni ingestione deve essere idempotente (upsert su chiave naturale).
4. Ogni modifica allo schema = nuovo file in supabase/migrations/,
   mai modificare migration già applicate.
5. Ogni fonte esterna deve avere il fallback CSV in scripts/import-csv.ts.
6. Le API key stanno in .env (vedi .env.example). Mai committarle.

## Convenzioni
- TypeScript, Deno per le Edge Functions, tsx per gli script locali.
- Date sempre in timezone Europe/Rome per l'aggregazione giornaliera.
- Importi sempre numeric in €, mai float in centesimi.

## Stati COD
pending → shipped → delivered | cancelled | giacenza | returned
'giacenza' e 'returned' generano costi (vedi cost_rules), 'delivered'
genera revenue, 'cancelled' non genera né revenue né shipping.
```

---

## 7. Ordine di costruzione (sessioni Claude Code)

1. **Sessione 1** — `supabase/migrations/0001_init.sql` + seed `brands` e
   `cost_rules` con i costi attuali ONYX. Verifica view con dati finti.
2. **Sessione 2** — webhook Shopify + backfill storico da inizio maggio.
   Confronto con il foglio Google: i totali devono tornare.
3. **Sessione 3** — sync Meta Ads (cron + backfill spesa).
4. **Sessione 4** — esiti COD: API CodFacile/WiDrop se esistono, altrimenti
   import CSV. Da qui il P&L è completo, giacenze incluse.
5. **Sessione 5** — rifiniture: v_product_margin con COGS, alert
   (es. notifica se giacenze > X% degli spediti).

Ogni sessione produce qualcosa di già usabile. Dopo la 2 hai già più di
quanto il foglio Google ti dia oggi.
