-- I ruoli `ospite` e `coach` non erano ammessi dal vincolo.
--
-- `account_members.role` accettava solo owner, member e superadmin. Le due
-- funzioni scritte dopo — l'invito a uno spazio di procedure e l'accesso del
-- coach — inseriscono `ospite` e `coach`, e sarebbero fallite al primo uso
-- vero. In silenzio, per giunta: entrambi i flussi catturano l'errore e
-- restituiscono una nota, quindi la riga dell'invito nasceva e la persona
-- non poteva entrare — un accesso che sembra dato e non c'è.
--
-- È la stessa famiglia di `audit-colonne.py`: un vincolo in tabella non lo
-- vede nessun typecheck, e il costo si scopre a runtime su una funzione che
-- sembrava collegata.
--
-- La scala completa, dal più alto al più basso, è dichiarata in
-- `lib/ruoli.ts`: superadmin, owner, member, coach, ospite.

alter table account_members drop constraint if exists account_members_role_check;
alter table account_members add constraint account_members_role_check
  check (role in ('superadmin', 'owner', 'member', 'coach', 'ospite'));

comment on column account_members.role is
  'superadmin > owner > member > coach > ospite. Con più posti vince il più alto (lib/ruoli.ts).';

-- Rollback:
--   alter table account_members drop constraint account_members_role_check;
--   alter table account_members add constraint account_members_role_check
--     check (role in ('owner', 'member', 'superadmin'));
