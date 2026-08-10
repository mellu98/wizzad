-- InfiniteTalk nel catalogo motori (applicata anche via MCP: ai_models_infinitalk).
--
-- Il presentatore in una presa sola: i modelli image-to-video si fermano a
-- ~15s per clip, ma un talking-head lungo non si fa incollando clip — si fa
-- con un modello AUDIO-DRIVEN: una immagine + la voce intera, e il video dura
-- quanto l'audio. InfiniteTalk (docs.kie.ai/market/infinitalk/from-audio)
-- prende image_url (stringa singola), audio_url, prompt e resolution.
--
-- La stima a catalogo è per ~10 secondi di parlato e viene scalata sulla
-- durata reale al momento della prenotazione; il costo vero arriva dai
-- crediti KIE a fine job, come per tutto il resto.
--
-- Rollback: delete from ai_models where model_id = 'infinitalk/from-audio';

insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max, duration_field, duration_as_text, extra, stima, enabled, is_default, sort)
select b, 'kie', 'video', 'infinitalk/from-audio', 'InfiniteTalk · presa lunga',
       'Audio-driven: una immagine + la voce intera, il personaggio parla per tutta la durata dell''audio (nessun limite di clip). La stima è per ~10s di parlato e scala con la durata; il costo vero arriva dai crediti a fine job.',
       'image_url', 1, null, false, '{"resolution":"720p"}', 0.30, true, false, 40
from (values ('onyx'), ('max')) as t(b)
where not exists (select 1 from ai_models m where m.brand = t.b and m.model_id = 'infinitalk/from-audio');
