-- Higgsfield Soul (standard): la risoluzione giusta è 720p o 1080p.
--
-- La 0156 aveva messo «2K» leggendo la doc del Soul v2; l'endpoint
-- /higgsfield-ai/soul/standard ha risposto, con le credenziali giuste:
-- «Input should be '720p' or '1080p'». Si prende 1080p, la più alta che
-- accetta. Non si tocca la 0156: è già applicata.
--
-- Rollback: update ai_models set extra = extra || '{"resolution":"2K"}'::jsonb
--   where provider = 'higgsfield' and model_id = 'higgsfield-ai/soul/standard';

update ai_models
set extra = coalesce(extra, '{}'::jsonb) || '{"resolution": "1080p"}'::jsonb,
    note = 'REST diretta su api.higgsfield.ai (POST /higgsfield-ai/soul/standard): prompt, aspect_ratio (9:16 ok), resolution 720p o 1080p (verificato dal rifiuto del 20/09: 2K è del v2). Nessun riferimento. Chiave «id:secret» accettata in un campo solo.'
where provider = 'higgsfield' and kind = 'image' and model_id = 'higgsfield-ai/soul/standard';
