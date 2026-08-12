-- La clip parla o è muta (applicata anche via MCP: studio_scene_audio).
--
-- Due protocolli di produzione, e sbagliarli non dà un video brutto ma un
-- video che non si monta (formati.ts):
--   parlata = il personaggio DICE lo speech, lip-sync nativo del modello
--   muta    = clip senza parlato, la voce va sopra in montaggio (voce unica)
--   auto    = come è sempre stato: se la scena ha speech, lo dice
--
-- Rollback: alter table studio_scenes drop column if exists audio_mode;

alter table studio_scenes add column if not exists audio_mode text not null default 'auto'
  check (audio_mode in ('auto','parlata','muta'));
