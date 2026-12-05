-- wizzad.ai, tappa 2: le scelte del percorso guidato «Ad video» restano
-- sull'ad (formato, variante, da dove si è partiti, chi e dove). La pagina
-- «Ad in lavorazione» le rilegge nella Direzione: «come è girata quest'ad».
--
-- Una colonna sola, jsonb, perché i controlli cambiano da formato a formato
-- (regola 5: ogni formato ha i suoi controlli).
--
-- Rollback: alter table studio_projects drop column wizzad;
alter table studio_projects add column if not exists wizzad jsonb;
comment on column studio_projects.wizzad is 'Le scelte del percorso guidato di wizzad.ai: formato, variante, partenza, scelte del passo 4.';
