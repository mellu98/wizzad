-- La scheda VOCE del personaggio.
--
-- Lo stesso principio dei volti: ogni generazione è a sé, il modello non
-- ricorda niente, e ciò che deve restare uguale va ri-descritto parola per
-- parola in ogni prompt. Il volto ce l'ha (reference_urls + descrizione);
-- la voce no — e infatti lo stesso personaggio parlava con una voce diversa
-- a ogni clip. Due o tre tratti (timbro, età, cadenza), ricopiati verbatim:
-- due parafrasi della stessa voce sono due voci.

alter table studio_avatars add column if not exists voce_descrizione text;

-- Rollback: alter table studio_avatars drop column if exists voce_descrizione;
