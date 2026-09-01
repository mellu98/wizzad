-- Il tetto diventa settimanale, il rubinetto diventa il pool, e ogni spesa ha
-- un nome sopra.
--
-- ── Perché il giornaliero non funzionava ──────────────────────────────────
--
-- Un tetto giornaliero limita la velocità con la granularità sbagliata per
-- questo lavoro: un'ad si genera in un pomeriggio. Chi monta venti clip in un
-- giorno sbatte contro il tetto a metà lavoro e deve tornare domani — con
-- metà delle scene generate e metà no, che è il modo peggiore di lasciare
-- un'ad. Chi invece lavora due giorni al mese butta via 28 tetti su 30.
--
-- La settimana è la finestra su cui il lavoro si distribuisce davvero, ed è
-- anche quella su cui il rubinetto già erogava. Averne due diverse — una per
-- il limite di velocità, una per la quota erogata — significava due verità
-- sulla stessa settimana.
--
-- ── La settimana di chi, però ─────────────────────────────────────────────
--
-- Non il lunedì del calendario: i cicli partono quando il cliente si abbona,
-- quindi «il lunedì di ognuno è un giorno diverso» (è la stessa ragione per
-- cui il cron dell'erogazione gira ogni giorno e non ogni lunedì). La
-- finestra è ancorata a `accounts.ciclo_iniziato_il`.
--
-- Chi un ciclo non ce l'ha — perché paga il fornitore con la propria chiave e
-- il rubinetto non lo riguarda — riceve una finestra SCORREVOLE di 7 giorni.
-- Le due si comportano diversamente ed è voluto: la prima si azzera, la
-- seconda scivola. `ancorata` dice quale delle due, così l'interfaccia non
-- deve indovinarlo.
--
-- ── Cosa NON viene cancellato ─────────────────────────────────────────────
--
-- `daily_cap` resta in tabella. Non è pigrizia: è la storia dei tetti che sono
-- stati in vigore, e cancellarla renderebbe illeggibile perché in marzo un
-- brand ha smesso di generare. Non viene più applicata da nessuna parte.

-- ── 1. Il tetto settimanale ───────────────────────────────────────────────
alter table ai_budget add column if not exists weekly_cap numeric not null default 0;

-- La traduzione onesta del tetto che c'era: sette volte quello giornaliero.
-- Alzarlo o abbassarlo è una decisione del CEO, non di una migration.
update ai_budget
   set weekly_cap = round(coalesce(daily_cap, 0) * 7, 2)
 where weekly_cap = 0 and coalesce(daily_cap, 0) > 0;

comment on column ai_budget.daily_cap is
  'Storico: il tetto giornaliero in vigore fino alla 0142. Non più applicato.';
comment on column ai_budget.weekly_cap is
  'Il tetto di spesa sulla settimana del ciclo del brand (o sugli ultimi 7 giorni se un ciclo non c''è).';

-- ── 2. Chi ha speso ───────────────────────────────────────────────────────
--
-- Un account con tre persone dentro vedeva un totale e nessun nome. «Chi ha
-- bruciato il pool giovedì» non era una domanda con una risposta.
alter table ai_spend add column if not exists attore text;
alter table ai_usage add column if not exists attore text;

create index if not exists ai_spend_attore_idx on ai_spend (brand, attore, day);
create index if not exists ai_usage_attore_idx on ai_usage (brand, attore, created_at);

comment on column ai_spend.attore is
  'Email della persona che ha avviato la generazione. NULL per le spese di sistema (cron, coda).';

-- ── 3. Lo sconto sui crediti che porta il piano ───────────────────────────
--
-- Il pacchetto ha già il suo sconto a volume dentro il rapporto prezzo/valore.
-- Questo è il secondo sconto, e viaggia col piano: è la leva che rende un
-- piano superiore conveniente a chi consuma davvero, senza toccare il listino
-- dei pacchetti.
alter table billing_plans add column if not exists sconto_crediti numeric not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'billing_plans_sconto_crediti_ck'
  ) then
    alter table billing_plans
      add constraint billing_plans_sconto_crediti_ck
      check (sconto_crediti >= 0 and sconto_crediti < 1);
  end if;
end $$;

comment on column billing_plans.sconto_crediti is
  'Sconto aggiuntivo sui pacchetti crediti per chi ha questo piano. 0.10 = 10%.';

-- ── 4. La finestra settimanale ────────────────────────────────────────────
create or replace view v_settimana_brand
with (security_invoker = on) as
select
  a.brand,
  (now() at time zone 'Europe/Rome')::date as oggi,
  case
    when a.ciclo_iniziato_il is not null
     and a.ciclo_iniziato_il <= (now() at time zone 'Europe/Rome')::date
    then (a.ciclo_iniziato_il
          + (floor((((now() at time zone 'Europe/Rome')::date - a.ciclo_iniziato_il)) / 7.0) * 7)::int)
    -- Senza ciclo (o con un ciclo che parte domani) la finestra scorre.
    else ((now() at time zone 'Europe/Rome')::date - 6)
  end as inizio,
  (a.ciclo_iniziato_il is not null
   and a.ciclo_iniziato_il <= (now() at time zone 'Europe/Rome')::date) as ancorata
from accounts a;

-- ── 5. Il budget sulla settimana ──────────────────────────────────────────
create or replace view v_ai_budget_week
with (security_invoker = on) as
select
  b.brand,
  b.weekly_cap,
  b.autonomous,
  w.inizio,
  w.oggi,
  w.ancorata,
  coalesce(sum(s.reserved) filter (where s.status = 'reserved'), 0) as prenotato,
  coalesce(sum(coalesce(s.actual, s.reserved)) filter (where s.status = 'settled'), 0) as speso,
  greatest(
    b.weekly_cap
    - coalesce(sum(s.reserved) filter (where s.status = 'reserved'), 0)
    - coalesce(sum(coalesce(s.actual, s.reserved)) filter (where s.status = 'settled'), 0),
    0
  ) as residuo,
  count(s.id) filter (where s.status = 'settled') as operazioni
from ai_budget b
join v_settimana_brand w on w.brand = b.brand
left join ai_spend s
  on s.brand = b.brand and s.day >= w.inizio and s.day <= w.oggi
group by b.brand, b.weekly_cap, b.autonomous, w.inizio, w.oggi, w.ancorata;

-- ── 6. Il pool: il tetto e la quota erogata sono la stessa cosa ───────────
--
-- Per chi genera coi nostri crediti, la quota della settimana È il pool da cui
-- si attinge: due numeri diversi per la stessa cosa avrebbero prodotto il caso
-- in cui il tetto dice sì e il saldo dice no, con due messaggi d'errore che si
-- contraddicono.
--
-- `residuo` è il più stretto dei vincoli, e `morde` dice QUALE: dare «non puoi
-- generare» senza dire se è finita la settimana o sono finiti i crediti manda
-- ad alzare il tetto chi doveva ricaricare.
create or replace view v_pool_settimana
with (security_invoker = on) as
select
  w.brand,
  a.crediti_modo,
  w.inizio,
  w.oggi,
  w.ancorata,
  w.weekly_cap,
  w.prenotato,
  w.speso,
  w.residuo as residuo_tetto,
  coalesce(bk.erogato_residuo, 0) as pool_erogato,
  coalesce(bk.comprato_residuo, 0) as pool_comprato,
  coalesce(bk.saldo, 0) as saldo,
  case
    when a.crediti_modo = 'jarvis' then least(w.residuo, greatest(coalesce(bk.saldo, 0), 0))
    else w.residuo
  end as residuo,
  case
    when a.crediti_modo <> 'jarvis' then 'tetto'
    when coalesce(bk.saldo, 0) < w.residuo then 'saldo'
    else 'tetto'
  end as morde
from v_ai_budget_week w
join accounts a on a.brand = w.brand
left join v_credit_bucket bk on bk.brand = w.brand;

-- ── 7. Ogni spesa ha un nome sopra ────────────────────────────────────────
--
-- Due sorgenti perché sono due soldi diversi: le generazioni stanno in
-- `ai_spend` (euro di valore generativo), le chiamate a Claude in `ai_usage`
-- (token a listino). Sommarle in una colonna sola avrebbe nascosto quale
-- delle due sta crescendo.
create or replace view v_spesa_persona
with (security_invoker = on) as
select
  brand, attore, giorno, voce,
  sum(euro) as euro,
  sum(operazioni) as operazioni
from (
  select
    s.brand,
    coalesce(nullif(trim(s.attore), ''), '(non tracciato)') as attore,
    s.day as giorno,
    'generazioni'::text as voce,
    coalesce(s.actual, s.reserved) as euro,
    1 as operazioni
  from ai_spend s
  where s.status = 'settled'
  union all
  select
    u.brand,
    coalesce(nullif(trim(u.attore), ''), '(non tracciato)') as attore,
    (u.created_at at time zone 'Europe/Rome')::date as giorno,
    'claude'::text as voce,
    coalesce(u.cost_eur, 0) as euro,
    1 as operazioni
  from ai_usage u
) x
group by brand, attore, giorno, voce;

-- Le viste nascono senza permessi per anon/authenticated: le default
-- privileges del progetto sono revocate, e `security_invoker` è la seconda
-- rete. Il server legge con la chiave di servizio, come tutto il resto.
