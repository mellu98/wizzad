-- Il vestiario del personaggio: come è vestito in ogni clip.
--
-- Il volto lo tengono le foto di riferimento; i vestiti no — cambiano a ogni
-- generazione se nessuno li dice, e in un'ad a più clip lo stacco si vede in
-- montaggio. Prima il «come si veste» viveva solo nella descrizione libera
-- dell'avatar o nell'«aspetto» di un singolo percorso: qui diventa un campo
-- suo, letto da ogni prompt che descrive il personaggio.
--
-- Rollback: alter table studio_avatars drop column vestiario;
alter table studio_avatars add column if not exists vestiario text;
comment on column studio_avatars.vestiario is 'Come è vestito il personaggio, identico in ogni clip (testo per il prompt).';
