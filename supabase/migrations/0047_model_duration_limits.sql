-- Limiti di durata per modello video.
--
-- Le scene ammettono 2-30s, ma ogni motore ha il suo intervallo (Kling 3.0:
-- 3-15s). Senza il limite nel catalogo, una durata fuori intervallo veniva
-- scoperta solo dal provider — dopo aver prenotato il budget e pagato
-- l'attesa. costruisciInput ora la stringe nell'intervallo del motore.
--
-- Rollback: alter table ai_models drop column duration_min, drop column duration_max;

alter table ai_models add column if not exists duration_min int;
alter table ai_models add column if not exists duration_max int;
update ai_models set duration_min = 3, duration_max = 15 where model_id = 'kling-3.0/video' and brand = 'onyx';
