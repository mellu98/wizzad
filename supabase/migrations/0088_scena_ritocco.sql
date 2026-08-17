-- Lo stato «ritocco»: una scena che ha la clip, ma la clip dice le parole di prima.
--
-- Nasce dalla terza banda della variante. Fino a oggi una scena aveva due sole
-- risposte possibili alla domanda «è pronta?»: `draft` (manca il materiale) o
-- `done` (c'è tutto). La variante per un altro pubblico ne ha creata una terza,
-- e non è derivabile da nessun conteggio: il frame c'è, la clip c'è, la regia
-- c'è — e l'audio della clip pronuncia la battuta vecchia.
--
-- Perché non `draft`: sarebbe vero («non è pronta») e inutile, perché non
-- direbbe che il materiale c'è già e che l'operazione da fare costa 0,10 € di
-- ridoppio invece di 0,65 € di rigenerazione. Perché non calcolarlo come si fa
-- con lo stato di un progetto: quello si deduce dai conteggi, questo è un fatto
-- sulla STORIA della riga — «questa clip è stata girata su un'altra battuta» —
-- e nessun conteggio lo rivela.
--
-- Il vincolo è il posto dove gli stati di una scena sono dichiarati: si estende
-- lì, non altrove.

alter table studio_scenes drop constraint if exists studio_scenes_status_check;

alter table studio_scenes add constraint studio_scenes_status_check
  check (status = any (array['draft'::text, 'generating'::text, 'done'::text, 'error'::text, 'ritocco'::text]));

-- Rollback:
--   update studio_scenes set status = 'draft' where status = 'ritocco';
--   alter table studio_scenes drop constraint studio_scenes_status_check;
--   alter table studio_scenes add constraint studio_scenes_status_check
--     check (status = any (array['draft','generating','done','error']));
-- Nota: il rollback PERDE l'informazione — le scene da ridoppiare tornano
-- indistinguibili dalle bozze, e la loro clip resta a dire le parole di prima.
