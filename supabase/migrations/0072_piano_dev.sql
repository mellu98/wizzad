-- Il piano gratuito, per i tester e per il team.
--
-- «Gratuito» è una BANDIERINA sul piano, non il prezzo a zero. La differenza
-- non è pignoleria: anche `beta` costa 0 €, ma è una prova di 14 giorni che
-- DEVE finire contro il muro dell'abbonamento. Se «gratuito» fosse dedotto dal
-- prezzo, ogni account beta scaduto resterebbe dentro per sempre — cioè il
-- muro appena costruito nascerebbe già rotto.
--
-- Un piano gratuito invece non ha niente da pagare, quindi non ha niente da
-- disdire e nessuna prova da far scadere: l'accesso è aperto finché il
-- superadmin non lo sospende. `pubblico = false`: non compare nei prezzi né
-- nel cambio piano — lo assegna solo chi gestisce la piattaforma.
--
-- Rollback:
--   delete from billing_plans where slug = 'dev';
--   alter table billing_plans drop column gratuito;

alter table billing_plans add column if not exists gratuito boolean not null default false;

insert into billing_plans (slug, nome, descrizione, prezzo_mese, prova_giorni, tetto_ai,
                           max_brand, max_utenti, pubblico, attivo, sort, gratuito)
values ('dev', 'Dev', 'Accesso di test: Studio e integrazioni AI, nessun abbonamento.',
        0, 0, 50, 1, 2, false, true, 90, true)
on conflict (slug) do update set gratuito = true, pubblico = false;

comment on column billing_plans.gratuito is
  'true = niente da pagare, niente da disdire, nessuna prova che scade. Solo assegnato dal superadmin.';
