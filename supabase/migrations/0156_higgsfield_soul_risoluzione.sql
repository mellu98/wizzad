-- Higgsfield Soul: la risoluzione che il motore accetta.
--
-- La riga nasceva con `extra.resolution = "720p"`, che Soul non conosce:
-- accetta «2K» e «4K» (docs.higgsfield.ai, /higgsfield-ai/soul/standard).
-- Anche con le credenziali giuste il primo job sarebbe stato rifiutato,
-- dopo la prenotazione. La nota ricordava ancora platform.higgsfield.ai,
-- che non è più l'endpoint: l'API pubblica sta su api.higgsfield.ai.
--
-- Rollback: update ai_models set extra = '{"resolution":"720p"}'::jsonb
--   where provider = 'higgsfield' and model_id = 'higgsfield-ai/soul/standard';

update ai_models
set extra = coalesce(extra, '{}'::jsonb) || '{"resolution": "2K"}'::jsonb,
    note = 'REST diretta su api.higgsfield.ai (POST /higgsfield-ai/soul/standard): prompt, aspect_ratio (9:16 ok), resolution 2K/4K. Nessun riferimento. Chiave «id:secret» accettata in un campo solo.'
where provider = 'higgsfield' and kind = 'image' and model_id = 'higgsfield-ai/soul/standard';
