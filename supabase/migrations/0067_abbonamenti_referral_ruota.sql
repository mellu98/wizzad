-- Abbonamenti, affiliati e ruota dei premi.
--
-- Un principio sopra tutti: **l'account È l'abbonamento**. Non c'è una tabella
-- `subscriptions` accanto ad `accounts` — sarebbero due verità sullo stesso
-- fatto, e prima o poi divergono. Qui `accounts` tiene lo stato (piano, prova,
-- rinnovo, pagamento) e queste tabelle tengono ciò che l'account non è: il
-- catalogo dei piani, gli sconti maturati, chi ha invitato chi, i premi.
--
-- Rollback:
--   drop table premi_assegnati, wheel_spins, wheel_tickets, wheel_prizes,
--              referrals, referral_codes, billing_coupons, billing_plans;
--   alter table accounts drop column referral_da, drop column prova_iniziata_il;

-- ── Il catalogo dei piani ───────────────────────────────────────────────────
--
-- I prezzi stanno qui, non nel codice: la stessa regola dei costi in
-- `cost_rules`. Cambiare un prezzo non deve essere un deploy.
create table if not exists billing_plans (
  slug          text primary key,
  nome          text not null,
  descrizione   text,
  prezzo_mese   numeric not null default 0,
  prezzo_anno   numeric,
  -- quanto dura la prova gratuita di questo piano, in giorni. 0 = nessuna.
  prova_giorni  integer not null default 0,
  -- il tetto AI giornaliero incluso, in euro. null = da impostare a mano.
  tetto_ai      numeric,
  max_brand     integer not null default 1,
  max_utenti    integer not null default 3,
  moduli        text[] not null default '{}',
  pubblico      boolean not null default true,
  attivo        boolean not null default true,
  sort          integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Quando è cominciata la prova, e da chi arriva questo account.
alter table accounts add column if not exists prova_iniziata_il date;
alter table accounts add column if not exists referral_da text;

-- ── Gli sconti maturati ─────────────────────────────────────────────────────
--
-- Un coupon vale UN periodo di fatturazione. Due referral non fanno un mese
-- gratis: fanno due mesi al 50%, in coda. È la lettura onesta di «sconto del
-- 50% sulla subscription del mese prossimo», e impedisce che dieci inviti
-- azzerino l'abbonamento per sempre.
create table if not exists billing_coupons (
  id            bigserial primary key,
  brand         text not null,
  percentuale   integer not null check (percentuale > 0 and percentuale <= 100),
  -- quanti periodi copre questo coupon (di norma 1)
  periodi       integer not null default 1,
  motivo        text not null,
  -- da dove nasce: 'referral', 'ruota', 'manuale'
  origine       text not null default 'manuale',
  origine_ref   bigint,
  valido_dal    date not null default current_date,
  scade_il      date,
  usato_il      date,
  usato_su      text,
  creato_il     timestamptz not null default now()
);

create index if not exists idx_coupons_brand on billing_coupons (brand, usato_il, valido_dal);

-- ── Affiliati ───────────────────────────────────────────────────────────────

create table if not exists referral_codes (
  codice     text primary key,
  brand      text not null,
  attivo     boolean not null default true,
  nota       text,
  creato_il  timestamptz not null default now()
);

create index if not exists idx_referral_codes_brand on referral_codes (brand);

-- Chi ha invitato chi, e a che punto è.
--
--   registrato → l'invitato ha aperto un account
--   convertito → l'invitato ha pagato: solo qui scatta il premio
--   annullato  → rimborso, frode, o account chiuso prima di pagare
--
-- Il premio scatta alla CONVERSIONE, non alla registrazione: premiare la
-- registrazione paga chi crea account finti.
create table if not exists referrals (
  id             bigserial primary key,
  codice         text not null references referral_codes(codice) on delete cascade,
  referrer_brand text not null,
  invitato_brand text,
  invitato_email text,
  stato          text not null default 'registrato',
  premio_id      bigint,
  creato_il      timestamptz not null default now(),
  convertito_il  timestamptz,
  nota           text
);

create unique index if not exists uq_referral_invitato on referrals (invitato_brand)
  where invitato_brand is not null;
create index if not exists idx_referrals_referrer on referrals (referrer_brand, stato);

-- ── La ruota ────────────────────────────────────────────────────────────────
--
-- I pesi stanno in tabella e li cambia il superadmin. La probabilità NON è una
-- colonna: si calcola da peso / somma dei pesi attivi. Scriverla sarebbe un
-- numero che smette di essere vero appena si aggiunge un premio.
create table if not exists wheel_prizes (
  id           bigserial primary key,
  -- null = premio di piattaforma, valido per tutti
  brand        text,
  nome         text not null,
  descrizione  text,
  -- crediti | ricarica | servizio | consulenza | coupon | niente
  tipo         text not null,
  -- il valore economico del premio, per calcolare il costo atteso di un giro
  valore_eur   numeric not null default 0,
  -- per i premi di tipo coupon: quanto sconto, e per quanti periodi
  sconto_pct   integer,
  sconto_periodi integer not null default 1,
  -- il peso relativo: la probabilità è peso / somma dei pesi attivi
  peso         integer not null default 1 check (peso >= 0),
  -- quante volte può ancora uscire. null = illimitato
  stock        integer,
  colore       text,
  attivo       boolean not null default true,
  sort         integer not null default 0,
  creato_il    timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Un giro non è gratis: si guadagna. Così la ruota non è un rubinetto aperto.
create table if not exists wheel_tickets (
  id          bigserial primary key,
  brand       text not null,
  -- referral | traguardo | manuale
  motivo      text not null,
  origine_ref bigint,
  usato_il    timestamptz,
  scade_il    date,
  creato_il   timestamptz not null default now()
);

-- Un premio per nome e per brand: senza, rieseguire il seed li duplica.
create unique index if not exists uq_wheel_prize_nome
  on wheel_prizes (coalesce(brand, '~piattaforma~'), nome);

create index if not exists idx_tickets_brand on wheel_tickets (brand, usato_il);

-- Il giro fatto, con la fotografia delle probabilità di quel momento.
--
-- Senza lo snapshot, cambiare un peso domani riscriverebbe la storia di oggi:
-- «con che probabilità è uscita quella consulenza?» non avrebbe più risposta.
create table if not exists wheel_spins (
  id           bigserial primary key,
  brand        text not null,
  ticket_id    bigint references wheel_tickets(id) on delete set null,
  prize_id     bigint references wheel_prizes(id) on delete set null,
  prize_nome   text not null,
  prize_tipo   text not null,
  probabilita  numeric,
  pesi         jsonb,
  attore       text,
  creato_il    timestamptz not null default now()
);

create index if not exists idx_spins_brand on wheel_spins (brand, creato_il desc);

-- Il premio da consegnare. I coupon si applicano da soli; una consulenza o due
-- creative le fa una persona, e finché non le ha fatte il premio è aperto.
create table if not exists premi_assegnati (
  id           bigserial primary key,
  brand        text not null,
  spin_id      bigint references wheel_spins(id) on delete set null,
  referral_id  bigint references referrals(id) on delete set null,
  tipo         text not null,
  nome         text not null,
  descrizione  text,
  valore_eur   numeric not null default 0,
  -- aperto | riscattato | scaduto | annullato
  stato        text not null default 'aperto',
  nota         text,
  scade_il     date,
  creato_il    timestamptz not null default now(),
  chiuso_il    timestamptz
);

create index if not exists idx_premi_brand on premi_assegnati (brand, stato, creato_il desc);

-- ── I piani di partenza ─────────────────────────────────────────────────────
--
-- Beta: quattordici giorni, tutto acceso, nessuna carta. Il prezzo a zero è
-- volutamente esplicito: un piano senza prezzo si vende male e si misura peggio.
insert into billing_plans (slug, nome, descrizione, prezzo_mese, prova_giorni, tetto_ai, max_brand, max_utenti, pubblico, sort)
values
  ('beta',   'Beta',    'Quattordici giorni con tutto acceso, senza carta.',            0,   14, 5,  1, 3, true,  0),
  ('ads_ai', 'Ads AI',  'Solo la fabbrica creativa: Studio, tools e integrazioni AI.',  97,  14, 10, 1, 3, true, 10),
  ('pro',    'Pro',     'Tutto: P&L, Track''em, Control Tower, Studio, Hermes.',        197, 14, 25, 3, 8, true, 20)
on conflict (slug) do nothing;

-- ── I premi di partenza ─────────────────────────────────────────────────────
--
-- I pesi sono una proposta, non una verità: si cambiano dal superadmin, che
-- mostra probabilità reale e costo atteso per giro prima di salvare.
insert into wheel_prizes (nome, descrizione, tipo, valore_eur, sconto_pct, peso, stock, colore, sort)
values
  ('Niente questa volta', 'Capita. Il prossimo giro è già tuo.',                      'niente',     0,   null, 34, null, '#62626f',  0),
  ('10 € di crediti AI',  'Ricarica del tetto generativo.',                           'crediti',    10,  null, 26, null, '#14b8a6', 10),
  ('25 € di crediti AI',  'Ricarica del tetto generativo.',                           'crediti',    25,  null, 14, null, '#0ea5e9', 20),
  ('Sconto 25%',          'Un mese al 25% di sconto.',                                'coupon',     25,  25,   12, null, '#6366f1', 30),
  ('Sconto 50%',          'Un mese al 50% di sconto.',                                'coupon',     50,  50,   7,  null, '#7c6cf0', 40),
  ('2 creative dal team', 'Due creative prodotte dal nostro team per il tuo brand.',   'servizio',   200, null, 5,  20,   '#db2777', 50),
  ('Mese gratis',         'Il prossimo rinnovo è a zero.',                            'coupon',     197, 100,  1,  10,   '#f59e0b', 60),
  ('Consulenza col founder', 'Un''ora uno a uno sul tuo account.',                     'consulenza', 300, null, 1,  6,    '#fb7185', 70)
on conflict (coalesce(brand, '~piattaforma~'), nome) do nothing;
