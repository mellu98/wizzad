-- Lo stile degli INSERTI, separato da quello di chi parla.
--
-- In un'ad divulgativa che funziona il presentatore sta in un mondo (clay,
-- UGC, cartoon) e gli inserti in un altro — l'anatomia in 3D, la macro del
-- prodotto, la schermata. Il contrasto non è un difetto: è ciò che fa capire
-- che l'inserto è una PROVA e non un'altra battuta della storia.
--
-- Con un campo solo, ogni b-roll nasceva nell'estetica del parlante: una
-- sezione anatomica in plastilina non dimostra niente.
alter table studio_projects
  add column if not exists stile_broll text;

alter table studio_preset
  add column if not exists stile_broll text;

comment on column studio_projects.stile_broll is
  'Lo stile visivo degli inserti di questa ad (lib/studio/stili-broll.ts). NULL = stessa estetica del parlante.';

-- Rollback:
--   alter table studio_projects drop column stile_broll;
--   alter table studio_preset drop column stile_broll;
