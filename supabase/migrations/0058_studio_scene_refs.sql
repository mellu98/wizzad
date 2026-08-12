-- Riferimenti visivi per scena (applicata anche via MCP: studio_scene_refs).
--
-- «In questa scena deve comparire il logo di Shopify»: un elemento grafico
-- che il modello non può inventare va ALLEGATO, non descritto. Ogni scena
-- porta i suoi riferimenti (max 4), che entrano etichettati nella
-- generazione dell'immagine della scena — è lì che l'elemento prende posto;
-- la clip poi parte da quel frame.
--
-- Rollback: alter table studio_scenes drop column if exists ref_urls;

alter table studio_scenes add column if not exists ref_urls jsonb not null default '[]'::jsonb;
