-- Stato emotivo della scena (applicata anche via MCP: studio_scene_mood).
--
-- «Marco è ESAUSTO davanti al pc» non è la stessa scena di «Marco al pc»:
-- l'emozione va dichiarata, o il modello mette la faccia neutra di default.
-- Il catalogo (lib/studio/emozioni.ts) traduce ogni emozione in espressione
-- facciale + linguaggio del corpo, in inglese, per immagine e clip.
--
-- mood = null significa neutro: nessuna iniezione, comportamento di prima.
--
-- Rollback: alter table studio_scenes drop column if exists mood;

alter table studio_scenes add column if not exists mood text;
