-- Gemini Omni 1.2 Flash (e il suo allungamento) nel catalogo di produzione.
--
-- Perché: finora le due righe esistevano solo in dashboard/scripts/motore/prepara.sql
-- (database locale). Sul database vero «Persona che parla» non trovava il motore
-- e rifiutava la creazione dell'ad. Qui entrano nel catalogo di piattaforma
-- (brand null, che si copia sui brand nuovi) e in ogni brand che ha già Kie
-- video. Stime in euro per 10 secondi di ripresa (9-10 crediti Kie al secondo)
-- e per il caso peggiore dell'allungamento (25 secondi a 9 crediti). Non
-- predefiniti: il motore lo sceglie la ricetta del formato. Si può rilanciare.
--
-- Rollback:
--   delete from ai_models where provider = 'kie' and kind = 'video'
--     and model_id in ('google/gemini-omni-flash-1-2', 'google/gemini-omni-flash-1-2-extend')
--     and not exists (select 1 from ai_spend s where s.model_id = ai_models.model_id);
--   (se c'è già spesa registrata, spegnere: update ai_models set enabled = false where ...)
insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max,
                       duration_field, duration_as_text, duration_min, duration_max,
                       prompt_max, extra, stima, enabled, is_default, sort)
select b.brand, 'kie', 'video', v.model_id, v.label, v.note, 'image_urls', 1,
       'duration', false, v.dmin, v.dmax, 20000, v.extra::jsonb, v.stima, true, false, v.sort
from (select distinct brand from ai_models where provider = 'kie' and kind = 'video') b
cross join (values
  ('google/gemini-omni-flash-1-2', 'Gemini Omni 1.2 Flash',
   'Clip con la voce del motore (audio nativo): volto e voce fissati dal personaggio Omni (character_ids), il frame come riferimento in image_urls. Durata intera da 3 a 15 secondi. 10 crediti Kie al secondo a 1080p: la stima vale 10 secondi.',
   3, 15, '{"resolution":"1080p","character_field":"character_ids","character_max":2}', 0.46, 44),
  ('google/gemini-omni-flash-1-2-extend', 'Gemini Omni 1.2 Flash · allunga',
   'Allunga una clip Omni 1.2 Flash già fatta: da 3 a 10 secondi in più in coda, stessa ripresa. La stima vale il caso peggiore, 25 secondi a 9 crediti Kie al secondo (720p).',
   3, 10, '{}', 1.05, 45)
) as v(model_id, label, note, dmin, dmax, extra, stima, sort)
where not exists (
  select 1 from ai_models m
  where m.brand is not distinct from b.brand and m.provider = 'kie' and m.kind = 'video' and m.model_id = v.model_id
);
