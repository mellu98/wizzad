-- Wan 2.6 Flash entra nel catalogo: la clip silenziosa a un quinto del prezzo.
--
-- Misurato il 09/09/2026 su una scena vera (job 887, 9:16, image-to-video):
-- 20 crediti per 5 s (4 cr/s) contro i ~20 cr/s di Kling 3.0 con audio,
-- 51 s di attesa, 716×1284 a 30 fps, movimento fedele al fotogramma.
-- Serve dove l'audio del motore si butta comunque: inserti b-roll, scene
-- mute, voce fuori campo. Non è il motore per il parlato in camera: non
-- parla, e non ha il lip-sync nativo di Kling.
--
-- Tre metadati nostri in `extra`, letti da `costruisciInput` e mai inoltrati:
-- - `audio_field`: come si chiama l'interruttore audio (`audio`);
-- - `duration_values`: le sole durate accettate (5/10/15) — una scena da 8 s
--   viene arrotondata alla prima ammessa sopra, altrimenti il provider
--   rifiuta prima che il job esista;
-- - `audio: false` resta il default per chi non dichiara niente;
-- - `ruolo: "silenzioso"`: è il candidato che `motoreSilenzioso()` sceglie da
--   solo per scene mute, inserti e voce fuori campo quando l'ad non ha un
--   motore impostato. Il ruolo sta in tabella, non un id nel codice.
--
-- Provati e scartati lo stesso giorno: `hailuo/2-3-image-to-video-standard`
-- (id inventato, "Internal Error" al primo job — la doc mostra solo -pro) e
-- `grok-imagine/image-to-video` (14,4 cr per 6 s ma esce a 400×736: non è
-- risoluzione da consegna, e il prompt vuole l'inglese).
--
-- Rollback: delete from ai_models where model_id = 'wan/2-6-flash-image-to-video';

-- Riga di piattaforma: è quella che `seed_catalogo_modelli` copia ai brand nuovi.
-- Con `brand` NULL l'indice unico non aggancia `on conflict` (i NULL sono
-- distinti): si controlla a mano, o rilanciare la migration la duplicherebbe.
insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max,
  duration_field, duration_as_text, duration_min, duration_max, extra, stima, enabled, is_default, sort, prompt_max)
select null, 'kie', 'video', 'wan/2-6-flash-image-to-video', 'Wan 2.6 Flash · silenzioso',
  'Market KIE verificato il 09/09/2026 (job 887): image_urls, duration stringa 5/10/15, 720p, senza audio. ~4 crediti/s: il motore per inserti, scene mute e voce fuori campo.',
  'image_urls', 1, 'duration', true, 5, 15,
  '{"audio": false, "resolution": "720p", "audio_field": "audio", "duration_values": ["5", "10", "15"], "ruolo": "silenzioso"}'::jsonb,
  0.15, true, false, 80, 1500
where not exists (select 1 from ai_models where brand is null and provider = 'kie' and kind = 'video' and model_id = 'wan/2-6-flash-image-to-video');

update ai_models
set extra = coalesce(extra, '{}'::jsonb) || '{"audio_field": "audio", "duration_values": ["5", "10", "15"], "ruolo": "silenzioso"}'::jsonb
where provider = 'kie' and kind = 'video' and model_id = 'wan/2-6-flash-image-to-video';

-- Ai brand che hanno già il catalogo KIE (quelli con Kling): stessa riga.
insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max,
  duration_field, duration_as_text, duration_min, duration_max, extra, stima, enabled, is_default, sort, prompt_max)
select k.brand, p.provider, p.kind, p.model_id, p.label, p.note, p.ref_field, p.ref_max,
  p.duration_field, p.duration_as_text, p.duration_min, p.duration_max, p.extra, p.stima, p.enabled, false, p.sort, p.prompt_max
from ai_models p
join (select distinct brand from ai_models where provider = 'kie' and kind = 'video' and model_id = 'kling-3.0/video' and brand is not null) k on true
where p.brand is null and p.provider = 'kie' and p.kind = 'video' and p.model_id = 'wan/2-6-flash-image-to-video'
on conflict (brand, provider, kind, model_id) do update
set label = excluded.label, note = excluded.note, extra = excluded.extra, stima = excluded.stima,
    duration_min = excluded.duration_min, duration_max = excluded.duration_max, prompt_max = excluded.prompt_max;
