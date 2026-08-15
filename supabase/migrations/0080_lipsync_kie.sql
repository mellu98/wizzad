-- Adatta lip-sync via KIE (Kling).
--
-- ElevenLabs legge bene ma suona piatto su certe lingue; le voci di Kling
-- (lip-sync nativo di KIE) sono più naturali e ridoppiano una clip GIÀ
-- generata: labbra rifatte sull'audio nuovo, voce sostituita.
--
-- Due pezzi:
--   1. la voce KIE che il CEO «tiene tracciata»: un id per progetto, non un
--      valore sparso nei prompt;
--   2. la riga di catalogo del modello lip-sync, per ogni brand (i brand
--      futuri la ricevono da seed_catalogo_modelli, che copia da onyx).
--
-- Il model_id è quello del market KIE e può cambiare: se KIE risponde
-- «model not supported», la diagnosi dello Studio dice già di correggerlo
-- nel catalogo. La stima è prudente e si corregge dal catalogo.
--
-- Rollback:
--   alter table studio_projects drop column kie_voice_id;
--   delete from ai_models where model_id = 'kling/lip-sync';

alter table studio_projects add column if not exists kie_voice_id text;

insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max,
                       duration_field, duration_as_text, extra, stima, enabled, is_default, sort)
select b.brand, 'kie', 'video', 'kling/lip-sync', 'Kling Lip-Sync',
       'Ridoppia una clip esistente: labbra sull''audio nuovo. Modo testo (voce KIE) o audio.',
       null, 0, null, false, '{}'::jsonb, 0.10, true, false, 90
from (select distinct brand from ai_models) b
where not exists (
  select 1 from ai_models m where m.brand = b.brand and m.model_id = 'kling/lip-sync'
);
