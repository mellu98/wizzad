-- La valuta dell'abbonamento, e gli accordi su misura per gli affiliati.
--
-- ── Valute ──────────────────────────────────────────────────────────────────
--
-- Il listino resta UNO, in euro. La valuta è una conversione col tasso
-- impostato A MANO dal superadmin — niente cambio live: un canone che si
-- muove col mercato è un prezzo che nessuno ha promesso, e un cliente
-- brasiliano non deve scoprire a fine mese che il suo abbonamento è
-- rincarato perché il real è sceso. Quando il tasso va aggiornato, lo
-- aggiorni tu, e vale dal prossimo rinnovo.
--
-- I coupon restano in PERCENTUALE proprio per questo: una percentuale non ha
-- valuta, quindi gli sconti non si rompono quando il tasso cambia.
--
-- ── Accordi per codice ──────────────────────────────────────────────────────
--
-- Ogni codice porta il SUO accordo, con due lati separati:
--
--   lato invitato  → cosa ottiene chi entra col codice (sconto % per N periodi);
--   lato referrer  → cosa ottiene chi l'ha portato (sconto % per N conversioni,
--                    più l'eventuale giro di ruota).
--
-- Il default è l'accordo standard di piattaforma (50% un mese + un giro). Un
-- affiliato con un accordo diverso ha un codice con numeri diversi — la regola
-- sta sulla riga, non in un if nel codice, e si legge dalla plancia.
--
-- I codici degli affiliati possono essere LEGGIBILI («CAMI20»): un codice che
-- si dice a voce in un video deve potersi ricordare. Quelli auto-generati dei
-- clienti restano casuali — lì l'indovinabilità è un difetto, non un pregio.
--
-- Rollback:
--   alter table referral_codes drop column etichetta, drop column sconto_invitato_pct,
--     drop column sconto_invitato_periodi, drop column premio_referrer_pct,
--     drop column premio_referrer_periodi, drop column con_giro, drop column max_usi,
--     drop column scade_il, drop column accordo;
--   alter table accounts drop column valuta;
--   drop table billing_valute;

create table if not exists billing_valute (
  codice     text primary key,          -- ISO 4217: EUR, USD, BRL…
  nome       text not null,
  -- quante unità di questa valuta per 1 euro. Manuale, mai da un feed.
  tasso      numeric not null check (tasso > 0),
  attiva     boolean not null default true,
  sort       integer not null default 0,
  updated_at timestamptz not null default now()
);

-- Tassi di partenza: sono un valore di apertura, non una verità di mercato.
-- La plancia mostra da quanto non vengono toccati.
insert into billing_valute (codice, nome, tasso, sort) values
  ('EUR', 'Euro',             1,    0),
  ('USD', 'Dollaro USA',      1.10, 10),
  ('GBP', 'Sterlina',         0.85, 20),
  ('CHF', 'Franco svizzero',  0.94, 30),
  ('BRL', 'Real brasiliano',  6.30, 40)
on conflict (codice) do nothing;

alter table accounts add column if not exists valuta text not null default 'EUR'
  references billing_valute(codice);

-- ── L'accordo sul codice ────────────────────────────────────────────────────

alter table referral_codes add column if not exists etichetta text;
alter table referral_codes add column if not exists sconto_invitato_pct integer not null default 0
  check (sconto_invitato_pct between 0 and 100);
alter table referral_codes add column if not exists sconto_invitato_periodi integer not null default 1
  check (sconto_invitato_periodi >= 1);
alter table referral_codes add column if not exists premio_referrer_pct integer not null default 50
  check (premio_referrer_pct between 0 and 100);
alter table referral_codes add column if not exists premio_referrer_periodi integer not null default 1
  check (premio_referrer_periodi >= 1);
alter table referral_codes add column if not exists con_giro boolean not null default true;
alter table referral_codes add column if not exists max_usi integer;
alter table referral_codes add column if not exists scade_il date;
alter table referral_codes add column if not exists accordo text;

comment on column billing_valute.tasso is
  'Unità per 1 EUR, impostato a mano. Vale dal prossimo rinnovo, mai retroattivo.';
comment on column referral_codes.accordo is
  'L''accordo con l''affiliato, in parole: chi è, cosa gli spetta, fino a quando.';
