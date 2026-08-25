-- I b-roll come scene FIGLIE, e le camere fisse per avatar.
--
-- Un b-roll non è la continuazione della clip che lo precede: è una clip
-- separata, girata a parte, che in montaggio può andare sopra il parlato,
-- in split screen o non andare affatto. Finora era una scena come le altre,
-- indistinguibile — e in una lista di quaranta scene non si capiva più quale
-- inserto apparteneva a quale battuta.
--
-- Il legame esplicito serve a tre cose: mostrarlo attaccato alla sua scena,
-- non contarlo come una battuta nel copione, e poterlo scartare senza
-- toccare il parlato.
alter table studio_scenes
  add column if not exists parent_scene_id bigint references studio_scenes(id) on delete cascade;

create index if not exists idx_studio_scenes_parent on studio_scenes(parent_scene_id) where parent_scene_id is not null;

comment on column studio_scenes.parent_scene_id is
  'La scena madre di un b-roll: l''inserto appartiene a quella battuta. NULL per le scene normali.';

-- Le camere fisse per avatar: in un'intervista ogni persona ha la SUA
-- inquadratura, e ogni sua clip parte da lì. Tenerle sul progetto invece che
-- sulla scena è ciò che le rende una regola della serie e non una scelta
-- ripetuta quaranta volte a mano.
alter table studio_projects
  add column if not exists camere jsonb;

comment on column studio_projects.camere is
  'Inquadratura fissa per avatar: { "<avatar_id>": "url del frame }. Ogni clip di quell''avatar parte da qui.';

-- Rollback:
--   alter table studio_scenes drop column parent_scene_id;
--   alter table studio_projects drop column camere;
