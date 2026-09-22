-- HeyGen come motore, e il formato lungo.
--
-- Perché serve un motore in più invece di un modello in più: i motori KIE
-- fanno clip da 5-15 secondi partendo da un fotogramma, e una VSL da quattro
-- minuti con quello si costruisce a pezzi — trenta clip, trenta lip-sync,
-- trenta occasioni che il volto derivi. HeyGen fa l'opposto: un avatar solo
-- che legge un copione intero in un file solo, con la sua voce. È la SPINA di
-- un long form, e il resto (i b-roll che la coprono, i sottotitoli, il
-- montaggio) Jarvis ce l'ha già.
--
-- Applicazione: `supabase db push` o incolla in SQL editor.
-- Rollback:
--   alter table ai_models drop constraint ai_models_provider_check;
--   alter table ai_models add constraint ai_models_provider_check
--     check (provider in ('kie','higgsfield'));
--   alter table studio_projects drop constraint studio_projects_tipo_chk;
--   alter table studio_projects add constraint studio_projects_tipo_chk
--     check (tipo in ('ad','nativa','traduzione'));
--   alter table studio_projects drop column if exists spina_scene_id;

-- 1. Il catalogo dei motori accetta un terzo fornitore.
alter table ai_models drop constraint if exists ai_models_provider_check;
alter table ai_models add constraint ai_models_provider_check
  check (provider in ('kie', 'higgsfield', 'heygen'));

-- 2. Un'ad lunga è un tipo di progetto, non una lunghezza.
--    Cambia cosa si guarda: non venti clip da dirigere, ma una spina e le
--    coperture sopra.
alter table studio_projects drop constraint if exists studio_projects_tipo_chk;
alter table studio_projects add constraint studio_projects_tipo_chk
  check (tipo in ('ad', 'nativa', 'traduzione', 'lungo'));

comment on column studio_projects.tipo is
  'ad = video con scene; nativa = copy lungo + una foto; traduzione = creative doppiata; lungo = una spina parlata (HeyGen) coperta dai b-roll';

-- 3. Qual è la scena che porta la spina.
--
--    Non si deduce da «la prima»: dopo un riordino la prima è un'altra, e la
--    spina è l'unica scena la cui clip contiene TUTTO l'audio dell'ad — se il
--    sistema la confonde con un inserto, la stringe sui silenzi di un
--    inserto. Sta sul progetto perché è una proprietà dell'ad, non della
--    scena, e con `on delete set null` cancellare quella scena lascia il
--    progetto coerente invece che appeso a un id che non esiste.
alter table studio_projects
  add column if not exists spina_scene_id bigint references studio_scenes(id) on delete set null;

comment on column studio_projects.spina_scene_id is
  'La scena che porta la spina parlata di un long form: la sua clip contiene tutto l''audio dell''ad.';
