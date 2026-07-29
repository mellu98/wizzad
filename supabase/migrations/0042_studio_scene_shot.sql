-- Cosa fanno le mani nella clip: 'prodotto' (lo tiene e lo mostra),
-- 'libere' (gesticola, e nessun oggetto compare in mano), oppure niente.
--
-- Sembra un dettaglio ed e' il difetto piu' comune delle clip AI: se non
-- dichiari cosa fa la mano libera, il modello ci mette qualcosa — spesso un
-- prodotto che non e' il nostro.
alter table studio_scenes add column if not exists shot text;
