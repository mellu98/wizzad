-- Avatar per scena (applicata anche via MCP: studio_scenes_avatar).
--
-- Un'ad con due personaggi (Marco e Luca, più Max nella CTA) non può avere
-- un solo avatar di progetto: ogni scena sceglie il suo, e vuoto significa
-- «quello del progetto», come per la voce.
--
-- Rollback: alter table studio_scenes drop column if exists avatar_id;

alter table studio_scenes add column if not exists avatar_id bigint references studio_avatars(id) on delete set null;
