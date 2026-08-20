-- I bottoni di una risposta sopravvivono al ricaricamento.
--
-- L'assistenza non risponde più solo con del testo: una risposta porta i
-- BOTTONI che fanno fare la cosa («Crea l'avatar», «Apri i motori») e gli
-- allegati che il cliente ha mandato. Senza un posto dove metterli, chi
-- riapre la pagina trova la conversazione monca — il testo che dice «premi
-- qui» e nessun qui da premere.
--
-- jsonb e non colonne: la forma di un'azione cambierà (oggi vai/chiedi,
-- domani magari un campo da compilare) e non è un dato su cui si fanno
-- query — si legge sempre insieme al suo messaggio.
--
-- Rollback: alter table assistenza_messaggi drop column meta;

alter table assistenza_messaggi add column if not exists meta jsonb;
