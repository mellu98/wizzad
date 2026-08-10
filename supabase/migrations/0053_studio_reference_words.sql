-- Il riferimento diventa leggibile e tagliabile nel tempo.
--
-- reference_translation: la traduzione fedele del transcript nella lingua di
-- destinazione (italiano). L'adattamento riscrive; la traduzione fa capire
-- cosa dice davvero l'ad prima di decidere cosa tenerne.
--
-- reference_words: i tempi parola per parola che Scribe restituisce già e che
-- finora venivano buttati. Servono a legare ogni frame marcato al pezzo di
-- copy che copre il lasso dal frame precedente: un taglio esatto, non una
-- proporzione.
--
-- Rollback:
--   alter table studio_projects drop column if exists reference_translation;
--   alter table studio_projects drop column if exists reference_words;

alter table studio_projects add column if not exists reference_translation text;
alter table studio_projects add column if not exists reference_words jsonb;
