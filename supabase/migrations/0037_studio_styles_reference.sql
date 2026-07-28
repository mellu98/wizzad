-- Stile dell'ad (preset), video di riferimento del competitor con trascritto,
-- e job di generazione legati a un avatar (per i ritratti di riferimento).
alter table studio_projects add column if not exists style text not null default 'ugc';
alter table studio_projects add column if not exists reference_video_url text;
alter table studio_projects add column if not exists reference_transcript text;
alter table studio_jobs add column if not exists avatar_id bigint references studio_avatars(id) on delete set null;
