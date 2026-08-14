-- Chi è questo account: la prima domanda, fatta una volta sola.
--
--   ecommerce    → vende prodotti fisici (COD o carta): P&L, tracking, consegne
--   infobusiness → vende corsi/servizi: creative e funnel, niente logistica
--   agenzia      → lavora per clienti: più brand sotto lo stesso account
--   prova        → sta guardando, non ha (ancora) nessuno dei tre
--
-- Il tipo NON cambia il piano né i prezzi: quelli restano decisioni di
-- fatturazione. Serve a tre cose: sapere chi entra, adattare i default, e
-- leggere in plancia che faccia ha la base clienti.
--
-- Rollback: alter table accounts drop column tipo_attivita, drop column onboarding_il;

alter table accounts add column if not exists tipo_attivita text
  check (tipo_attivita in ('ecommerce', 'infobusiness', 'agenzia', 'prova'));
alter table accounts add column if not exists onboarding_il timestamptz;
