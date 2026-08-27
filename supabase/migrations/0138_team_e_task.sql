-- Il team, e le cose da fare.
--
-- Fin qui c'erano i coach. Ma le persone che fanno girare il servizio sono
-- di più — head coach, editor che montano le creative, chi esegue i DFY — e
-- il meccanismo che serve loro è lo stesso: **una cosa da fare, la procedura
-- che dice come farla, una prova che è stata fatta**.
--
-- Perciò non nasce un secondo sistema: `del_coach` diventa l'anagrafica del
-- team con una MANSIONE, e le call diventano un tipo di lavoro fra altri.

-- ── Chi fa cosa ─────────────────────────────────────────────────────────
--
-- La mansione decide cosa vede e quali procedure gli toccano. Non è il
-- livello (quello è il contratto e riguarda i soldi): è il mestiere.
alter table del_coach add column if not exists mansione text not null default 'coach'
  check (mansione in ('coach', 'head_coach', 'editor', 'dfy', 'ops'));

comment on column del_coach.mansione is
  'Il mestiere, non il livello: coach, head coach, editor, DFY, ops. Decide quali procedure gli toccano.';

-- ── Le call che non sono consulenze ─────────────────────────────────────
--
-- Una call di formazione col head coach si traccia come una consulenza —
-- stessa procedura, stessa trascrizione, stessa verifica — ma non ha uno
-- studente e non fa maturare niente. Erano due cose diverse solo perché la
-- tabella non sapeva dirlo.
alter table del_call add column if not exists tipo text not null default 'consulenza'
  check (tipo in ('consulenza', 'formazione', 'interna'));
alter table del_call alter column studente_id drop not null;

comment on column del_call.tipo is
  'consulenza: col cliente, matura ore. formazione: col head coach. interna: riunione di team.';

-- ── Le cose da fare ─────────────────────────────────────────────────────
--
-- Il calendario personale di chi lavora. Tre sorgenti, e la sorgente conta
-- più della scadenza:
--
-- - `promessa` — l'ha detto lui in call. È la specie che si dimentica, ed è
--   quella che il cliente ricorda;
-- - `capo` — gliel'ha messa chi guida il team;
-- - `sistema` — la verifica ha trovato un pezzo mancante (il recap non
--   mandato, la call successiva non fissata) e l'ha aperta da sola.
--
-- Una task non è una nota: ha una scadenza, uno stato, e quando si chiude
-- resta scritto chi l'ha chiusa e quando. Senza, «l'avevo fatto» e «l'ho
-- fatto» diventano la stessa frase.
create table if not exists team_task (
  id           bigserial primary key,
  brand        text not null references brands(id) on delete cascade,
  -- di chi è: una task senza padrone non la fa nessuno
  coach_id     bigint not null references del_coach(id) on delete cascade,
  -- su chi, quando c'entra un cliente
  studente_id  bigint references del_studenti(id) on delete cascade,
  -- da dove nasce, quando nasce da una call
  call_id      bigint references del_call(id) on delete set null,
  titolo       text not null,
  dettaglio    text,
  fonte        text not null default 'capo'
               check (fonte in ('promessa', 'capo', 'sistema')),
  scadenza     date,
  stato        text not null default 'aperta'
               check (stato in ('aperta', 'fatta', 'annullata')),
  fatta_il     timestamptz,
  fatta_da     text,
  creata_da    text,
  creato_il    timestamptz not null default now()
);
create index if not exists idx_team_task_chi on team_task(brand, coach_id, stato, scadenza);
create index if not exists idx_team_task_studente on team_task(brand, studente_id);

-- Una promessa presa nella stessa call non si duplica a ogni riverifica: la
-- verifica si può rilanciare quante volte si vuole, e ogni volta rileggerebbe
-- gli stessi impegni.
create unique index if not exists idx_team_task_promessa
  on team_task(call_id, lower(titolo)) where fonte = 'promessa';

alter table team_task enable row level security;
revoke all on team_task from anon, authenticated;

comment on table team_task is
  'Il calendario di chi lavora. `fonte` dice da dove nasce: promessa in call, dal capo, o aperta dalla verifica.';

-- Rollback:
--   drop table team_task;
--   alter table del_call drop column tipo;
--   alter table del_coach drop column mansione;
