-- I b-roll figli condividono l'indice della madre, e devono poterlo fare.
--
-- `parent_scene_id` esiste dalla migration 0119, e la regola dichiarata è che
-- un inserto NON entra nel conto del copione: illustra la battuta che ha
-- sopra, quindi ne porta l'indice. Ma il vincolo unico su (project_id, idx)
-- era rimasto quello di prima, e rifiutava ogni figlio.
--
-- Effetto reale, misurato prima della correzione: **zero righe con
-- `parent_scene_id` in tutto il database**. La funzione b-roll non ha mai
-- prodotto un inserto da quando esiste. In due dei quattro punti che li
-- creano l'errore veniva mostrato; nel percorso Autority l'insert non era
-- controllato, quindi l'ad usciva senza la metà che la caratterizza e nessuno
-- sapeva perché.
--
-- L'unicità resta dove serve — due scene MADRI non possono occupare la stessa
-- posizione del copione — e sparisce dove non ha senso.

alter table studio_scenes drop constraint if exists studio_scenes_project_id_idx_key;

create unique index if not exists idx_scene_posizione
  on studio_scenes (project_id, idx)
  where parent_scene_id is null;

comment on index idx_scene_posizione is
  'La posizione nel copione è unica fra le scene madri. Gli inserti portano l''indice della madre: illustrano quella battuta, non ne occupano una propria.';

-- Rollback:
--   drop index idx_scene_posizione;
--   alter table studio_scenes add constraint studio_scenes_project_id_idx_key unique (project_id, idx);
