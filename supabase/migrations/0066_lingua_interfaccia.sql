-- La lingua dell'INTERFACCIA, che è un'altra cosa dalla lingua dei contenuti.
--
--   accounts.lingua     → in che lingua esce quello che il pubblico legge e
--                         sente (speech, copy, statiche, voce);
--   accounts.lingua_ui  → in che lingua è il pannello che usi tu.
--
-- Vanno tenute separate perché non coincidono quasi mai: un'agenzia italiana
-- che vende in Germania lavora in italiano e produce in tedesco.
--
-- Questo è solo il valore predefinito dell'account: la scelta della singola
-- persona sta in un cookie, così due soci possono lavorare in due lingue senza
-- imporsela a vicenda.
--
-- Rollback: alter table accounts drop column lingua_ui;

alter table accounts add column if not exists lingua_ui text not null default 'it';
