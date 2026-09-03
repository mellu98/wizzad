-- Un progetto dello Studio non è sempre un'ad con le scene: una native è un
-- copy lungo con una foto, una traduzione è una creative doppiata. Stanno
-- fra «Le tue ads» perché è lì che si cerca quello che si è fatto, e il tipo
-- dice alla card dove si apre.
--
-- Rollback: alter table studio_projects drop column tipo, drop column testo;
alter table studio_projects add column if not exists tipo text not null default 'ad';
alter table studio_projects add constraint studio_projects_tipo_chk check (tipo in ('ad', 'nativa', 'traduzione'));
alter table studio_projects add column if not exists testo text;
comment on column studio_projects.tipo is 'ad = video con scene; nativa = copy lungo + una foto; traduzione = creative doppiata';
comment on column studio_projects.testo is 'Il testo lungo del progetto (la lettera nativa). Le ads con scene non lo usano.';
