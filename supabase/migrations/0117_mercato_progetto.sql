-- 0117 — Il mercato di riferimento di un'ad, separato dalla lingua parlata.
--
-- Sono due cose diverse e confonderle produce ad sbagliate in silenzio:
-- la LINGUA è quella in cui i personaggi parlano (comanda prompt, budget di
-- parole, voce); il MERCATO è a chi si vende — valuta, prezzi, riferimenti
-- culturali, registro dell'offerta. Il caso che l'ha fatto nascere: girare
-- l'ad in inglese (dove il TTS rende meglio) per poi doppiarla in italiano —
-- lingua 'en', mercato 'it'. Vuoto significa «come la lingua», che resta il
-- default giusto per il caso comune.
--
-- Rollback: alter table studio_projects drop column if exists mercato;

alter table studio_projects add column if not exists mercato text;
