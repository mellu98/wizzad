-- Indici sulle FK calde dello Studio.
--
-- L'advisor segnala 48 foreign key senza indice; qui si coprono SOLO quelle
-- su cui l'app filtra davvero a ogni pagina — la libreria per progetto,
-- scena e avatar, i job per scena, i task per piano — e che rendono lenti
-- anche i delete a cascata (ogni delete del padre scandisce i figli senza
-- indice). Le altre (lookup di listino, colonne di configurazione) non
-- valgono un indice da mantenere.
--
-- Rollback: drop index if exists <nome>; per ognuno.

create index if not exists studio_assets_project_idx on studio_assets (project_id) where project_id is not null;
create index if not exists studio_assets_scene_idx   on studio_assets (scene_id)   where scene_id is not null;
create index if not exists studio_assets_avatar_idx  on studio_assets (avatar_id)  where avatar_id is not null;
create index if not exists studio_assets_chosen_idx  on studio_assets (chosen_id)  where chosen_id is not null;

create index if not exists studio_jobs_project_idx on studio_jobs (project_id) where project_id is not null;
create index if not exists studio_jobs_scene_idx   on studio_jobs (scene_id)   where scene_id is not null;
create index if not exists studio_jobs_avatar_idx  on studio_jobs (avatar_id)  where avatar_id is not null;

create index if not exists studio_scenes_avatar_idx on studio_scenes (avatar_id) where avatar_id is not null;
create index if not exists studio_scenes_luogo_idx  on studio_scenes (luogo_id)  where luogo_id is not null;

create index if not exists hermes_tasks_plan_idx  on hermes_tasks (plan_id)           where plan_id is not null;
create index if not exists hermes_tasks_agent_idx on hermes_tasks (assigned_agent_id) where assigned_agent_id is not null;
