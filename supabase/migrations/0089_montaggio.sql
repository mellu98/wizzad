-- Il montaggio di un'ad: l'unica decisione dell'editor che va ricordata.
--
-- L'editor interno non renderizza (su una funzione serverless sarebbe pagare
-- un container per fare quello che il computer dell'utente fa gratis): decide.
-- Ordine dei segmenti, tagli dentro le clip, card di testo, scritte sopra il
-- video, titolo. Questa colonna è quella decisione, e viaggia col progetto:
-- l'anteprima la legge, il pacchetto Remotion la cuoce dentro.
--
-- jsonb e non tabelle: un montaggio è UN documento che si salva intero a ogni
-- modifica — spezzarlo in righe vorrebbe dire transazioni per un dato che non
-- viene mai interrogato per pezzi. `null` = nessun montaggio: si esporta come
-- sempre, tutte le scene in ordine.

alter table studio_projects add column if not exists montaggio jsonb;

-- Rollback:
--   alter table studio_projects drop column montaggio;
-- Perde i montaggi salvati: i tagli e le scritte andrebbero rifatti a mano.
