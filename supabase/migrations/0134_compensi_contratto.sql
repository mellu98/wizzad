-- Il compenso del coach, come lo dice il contratto.
--
-- Il modello di prima (fisso mensile + tanto a call + tanto a studente) era
-- una supposizione. Il contratto reale è un'altra cosa, e le differenze non
-- sono di sfumatura — cambiano chi prende cosa:
--
-- 1. **due livelli**: Livello 1 a ora erogata sotto supervisione, Livello 2 a
--    ora più una **fee forfettaria per Pack**. Il passaggio non è una
--    decisione: scatta a 10 call condotte in autonomia e valutate ≥ 8/10,
--    **dal primo giorno del mese successivo** e senza effetto retroattivo;
-- 2. **la fee del Pack non è cumulabile con le ore** delle stesse sessioni.
--    È la regola più facile da sbagliare, e sbagliarla significa pagare due
--    volte lo stesso lavoro;
-- 3. **la fee matura in due tranche**: 50% all'assegnazione, 50% alla
--    chiusura — dove «chiusura» è l'ultima sessione PIÙ la final review;
-- 4. **se il percorso si interrompe**, la tranche 1 resta acquisita e la
--    tranche 2 è proporzionale alle sessioni erogate. Senza handover, la
--    tranche 2 non è dovuta;
-- 5. **tutto si liquida il 5 del mese successivo**, in un bonifico solo.
--
-- Come sempre: niente di calcolato finisce in tabella. Le tariffe hanno una
-- data di validità perché il compenso si RICALCOLA, e un livello che cambia
-- in agosto non deve riscrivere quello che si doveva a marzo.

-- ── Il contratto, riscritto sul vero ────────────────────────────────────
alter table del_contratti drop column if exists fisso_mensile;
alter table del_contratti drop column if exists per_call;
alter table del_contratti drop column if exists per_studente_mese;
alter table del_contratti drop column if exists bonus_gate;
alter table del_contratti drop column if exists bonus_completamento;

alter table del_contratti add column if not exists livello integer not null default 1;
alter table del_contratti add column if not exists tariffa_oraria numeric not null default 20;
-- Le percentuali dei bonus stanno qui e non nel codice: cambiarle è una
-- riga, non un deploy. E restano legate al contratto che le prevedeva.
alter table del_contratti add column if not exists upsell_pct numeric not null default 2.5;
alter table del_contratti add column if not exists dfy_pct numeric not null default 10;
alter table del_contratti add column if not exists garanzia_pct numeric not null default 50;
alter table del_contratti add column if not exists bonus_recensione numeric not null default 25;
alter table del_contratti add column if not exists bonus_recensione_video numeric not null default 75;
-- Le due soglie del passaggio di livello: quante call e con che punteggio.
alter table del_contratti add column if not exists soglia_call integer not null default 10;
alter table del_contratti add column if not exists soglia_punteggio integer not null default 8;

comment on column del_contratti.livello is
  'Livello 1: ora erogata in affiancamento. Livello 2: ora + fee per Pack.';

-- ── La fee del Pack ─────────────────────────────────────────────────────
alter table del_pacchetti add column if not exists fee_coach numeric;
alter table del_pacchetti add column if not exists sessioni_previste integer;

comment on column del_pacchetti.fee_coach is
  'La fee forfettaria che matura al coach di Livello 2 per questo Pack. NULL = nessuna fee.';
comment on column del_pacchetti.sessioni_previste is
  'Quante sessioni prevede il programma: è il denominatore della tranche 2 proporzionale.';

-- ── L'assegnazione: è lei che fa maturare le tranche ────────────────────
--
-- Non è una colonna su `del_studenti` perché un cliente può passare da un
-- coach a un altro: la tranche 1 l'ha presa il primo, la 2 la prende chi
-- porta a casa il percorso. Con una colonna sola, quella storia non esiste.
create table if not exists del_assegnazioni (
  id            bigserial primary key,
  brand         text not null references brands(id) on delete cascade,
  studente_id   bigint not null references del_studenti(id) on delete cascade,
  coach_id      bigint not null references del_coach(id) on delete cascade,
  assegnato_il  date not null,
  -- La chiusura è l'ultima sessione PIÙ la final review: due condizioni, e
  -- tenerle separate serve a vedere chi ha finito le call ma non ha
  -- compilato la review — che è il caso in cui la tranche 2 non matura.
  ultima_sessione_il date,
  final_review_il    date,
  -- Quante ne ha erogate davvero: è il numeratore della tranche 2 quando il
  -- percorso si interrompe.
  sessioni_erogate integer not null default 0,
  stato         text not null default 'in corso'
                check (stato in ('in corso', 'chiuso', 'interrotto', 'stornato')),
  -- Senza handover la tranche 2 non è dovuta: sta qui e non in una nota.
  handover_ok   boolean not null default true,
  -- Il cliente ha attivato la garanzia: +50% della fee, una volta sola.
  garanzia_estesa boolean not null default false,
  nota          text,
  creato_il     timestamptz not null default now()
);
create index if not exists idx_del_asseg_coach on del_assegnazioni(brand, coach_id, assegnato_il);
create index if not exists idx_del_asseg_studente on del_assegnazioni(brand, studente_id);

-- ── Il punteggio di una call ────────────────────────────────────────────
--
-- Tre criteri, dieci punti, e sono quelli del contratto — non un voto
-- inventato. Servono a una cosa sola: contare le call «di livello alto» che
-- fanno scattare il Livello 2.
alter table del_call add column if not exists punti_atteggiamento integer
  check (punti_atteggiamento between 0 and 3);
alter table del_call add column if not exists punti_competenza integer
  check (punti_competenza between 0 and 3);
alter table del_call add column if not exists punti_procedura integer
  check (punti_procedura between 0 and 4);
-- Una call in affiancamento non conta per il passaggio di livello: il
-- contratto dice «condotte in autonomia».
alter table del_call add column if not exists autonomia text not null default 'autonoma'
  check (autonomia in ('affiancata', 'autonoma'));
-- Criticità segnalate dal cliente o dal team: anche con 9/10, una call con
-- criticità non è «di livello alto».
alter table del_call add column if not exists criticita boolean not null default false;
alter table del_call add column if not exists valutata_da text;
alter table del_call add column if not exists valutata_il timestamptz;

-- ── I bonus e i compensi che non sono ore né fee ────────────────────────
create table if not exists del_bonus (
  id           bigserial primary key,
  brand        text not null references brands(id) on delete cascade,
  coach_id     bigint not null references del_coach(id) on delete cascade,
  studente_id  bigint references del_studenti(id) on delete set null,
  tipo         text not null check (tipo in
                ('upsell', 'recensione', 'recensione_video', 'dfy', 'garanzia_estesa', 'correzione')),
  -- L'importo su cui si calcola: il prezzo pieno del Pack nuovo, il ticket
  -- netto del servizio DFY. Resta scritto perché il conto si deve poter
  -- rifare a distanza di mesi.
  base         numeric,
  importo      numeric not null,
  -- Quando MATURA, che non è quando è stato deciso: l'upsell matura al
  -- pagamento, il DFY all'incasso.
  maturato_il  date not null,
  nota         text,
  creato_il    timestamptz not null default now()
);
create index if not exists idx_del_bonus_coach on del_bonus(brand, coach_id, maturato_il);

alter table del_assegnazioni enable row level security;
alter table del_bonus        enable row level security;
revoke all on del_assegnazioni, del_bonus from anon, authenticated;

comment on table del_assegnazioni is
  'Le due tranche della fee: 50% qui all''assegnazione, 50% alla chiusura. Un cliente che cambia coach ha due righe.';
comment on table del_bonus is
  'Upsell, recensioni, DFY, garanzia estesa. `maturato_il` è quando matura, non quando è stato deciso.';

-- Rollback:
--   drop table del_bonus, del_assegnazioni;
--   alter table del_call drop column punti_atteggiamento, drop column punti_competenza,
--     drop column punti_procedura, drop column autonomia, drop column criticita,
--     drop column valutata_da, drop column valutata_il;
--   alter table del_pacchetti drop column fee_coach, drop column sessioni_previste;
