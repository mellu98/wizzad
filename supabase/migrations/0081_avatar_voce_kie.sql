-- La voce come identità dell'avatar, al pari del volto.
--
-- Un personaggio ha DUE voci, con due ruoli diversi:
--   - voice_id (ElevenLabs, esisteva già): l'audio ♪ della scena e le clip
--     guidate dalla voce — pulita, va bene anche fuoricampo;
--   - kie_voice_id (Kling, nuova): la voce IN CLIP per l'adatta lip-sync,
--     più naturale quando il personaggio parla in camera.
--
-- La voce NARRANTE fuoricampo resta del progetto (voce unica): non è un
-- personaggio, è chi racconta.
--
-- La catena di coerenza nelle generazioni: scena (scelta esplicita) →
-- avatar della scena → progetto. Così lo stesso personaggio suona uguale
-- in ogni clip, come il volto resta uguale grazie alle reference.
--
-- Rollback: alter table studio_avatars drop column kie_voice_id;

alter table studio_avatars add column if not exists kie_voice_id text;
