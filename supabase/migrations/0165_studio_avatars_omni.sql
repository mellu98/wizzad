-- wizzad.ai, tappa 2: il personaggio Gemini Omni di un volto resta sul volto.
-- Il motore lo teneva nella sua cartella (stato.json); le schermate devono
-- ritrovarlo per fare la ripresa unica di «Persona che parla» con lo stesso
-- volto e la stessa voce. Crearlo da Kie è gratis.
--
-- Rollback: alter table studio_avatars drop column omni;
alter table studio_avatars add column if not exists omni jsonb;
comment on column studio_avatars.omni is 'Il personaggio Gemini Omni del volto: {personaggio, voce, preset, creato_il}. Gli id valgono solo per l''account Kie che li ha creati.';
