-- 0118 — La modalità audio «voce» esiste nel codice ma non nella constraint.
--
-- Il percorso audio-driven (ElevenLabs legge lo speech, InfiniTalk anima il
-- frame sul parlato vero) si attiva con audio_mode = 'voce': la rotta delle
-- scene lo accetta, genera-scena lo esegue, ma la check constraint ammetteva
-- solo auto|parlata|muta — quindi il valore non si poteva salvare e il
-- percorso era irraggiungibile dall'interfaccia. Trovato provando a usarlo.
--
-- Rollback:
--   alter table studio_scenes drop constraint studio_scenes_audio_mode_check;
--   alter table studio_scenes add constraint studio_scenes_audio_mode_check
--     check (audio_mode = any (array['auto','parlata','muta']));

alter table studio_scenes drop constraint if exists studio_scenes_audio_mode_check;
alter table studio_scenes add constraint studio_scenes_audio_mode_check
  check (audio_mode = any (array['auto'::text, 'parlata'::text, 'muta'::text, 'voce'::text]));
