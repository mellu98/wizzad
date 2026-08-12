-- Composizione avanzata della scena (applicata anche via MCP: studio_scene_layout).
--
-- «In questa scena ci sono DUE avatar: Marco a sinistra al pc, Luca a destra
-- che esce dal bar» — una scena così non si descrive a parole libere, si
-- COMPONE: tipo (standard o split), posizione del divisorio, chi sta da che
-- parte con la sua descrizione, e gli elementi (prodotto, loghi) piazzati nel
-- quadro col drag. La struttura sta qui; la regia in inglese viene composta
-- deterministicamente da lib/studio/composizione.ts — verificabile riga per
-- riga, come i verdetti.
--
-- layout = null significa scena standard: nessun cambiamento per le esistenti.
--
-- Rollback: alter table studio_scenes drop column if exists layout;

alter table studio_scenes add column if not exists layout jsonb;
