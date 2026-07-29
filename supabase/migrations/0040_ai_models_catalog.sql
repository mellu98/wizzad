-- Il catalogo dei modelli generativi.
--
-- Gli ID dei modelli cambiano nei market dei provider, e ogni modello vuole
-- l'input a modo suo: chi chiama i riferimenti `image_input`, chi `image_urls`,
-- chi non li accetta affatto. Se la mappatura sta nel codice, ogni cambio del
-- provider diventa un deploy. Qui sta in tabella, e si corregge dalla UI.
--
-- ATTENZIONE al motivo per cui questa tabella esiste davvero: `google/nano-banana`
-- NON accetta immagini di riferimento. Usarlo come modello immagini significa
-- generare senza le foto dell'avatar, cioe' con un volto diverso a ogni scena,
-- senza nessun errore che lo dica.

create table if not exists ai_models (
  id               bigserial primary key,
  brand            text not null default 'onyx',
  provider         text not null check (provider in ('kie','higgsfield')),
  kind             text not null check (kind in ('image','video')),
  model_id         text not null,
  label            text not null,
  note             text,
  -- come si chiama il campo dei riferimenti; null = il modello non li accetta
  ref_field        text,
  ref_max          integer not null default 0,
  -- come si chiama la durata, e se va passata come stringa
  duration_field   text,
  duration_as_text boolean not null default false,
  -- campi fissi da aggiungere all'input di ogni richiesta
  extra            jsonb not null default '{}'::jsonb,
  stima            numeric not null default 0,
  enabled          boolean not null default true,
  is_default       boolean not null default false,
  sort             integer not null default 100,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (brand, provider, kind, model_id)
);

create index if not exists ai_models_scelta_idx on ai_models (brand, kind, enabled, sort);

-- Un solo predefinito per tipo: e' un vincolo, non una convenzione.
create unique index if not exists ai_models_default_idx
  on ai_models (brand, kind) where is_default;

-- Il modello scelto per il singolo progetto batte il predefinito.
alter table studio_projects add column if not exists image_model_id bigint references ai_models(id) on delete set null;
alter table studio_projects add column if not exists video_model_id bigint references ai_models(id) on delete set null;

-- Provider e modello di ogni job: senza, non si sa con cosa e' stata fatta una
-- cosa venuta bene, e non la si puo' rifare.
alter table studio_jobs add column if not exists model_ref bigint references ai_models(id) on delete set null;

-- Seed. Gli ID e i nomi dei campi vengono dalla documentazione dei provider;
-- restano modificabili perche' i market cambiano piu' in fretta del codice.
insert into ai_models (provider, kind, model_id, label, note, ref_field, ref_max, duration_field, duration_as_text, extra, stima, is_default, sort)
values
  ('kie','image','nano-banana-2','Nano Banana 2','Fino a 14 immagini di riferimento: e'' il motore giusto per tenere il volto dell''avatar.','image_input',14,null,false,'{"resolution":"1K","output_format":"png"}',0.05,true,10),
  ('kie','image','nano-banana-pro','Nano Banana Pro','Fino a 8 riferimenti, image-to-image.','image_input',8,null,false,'{"resolution":"1K","output_format":"png"}',0.06,false,20),
  ('kie','image','google/nano-banana','Nano Banana (base)','NON accetta riferimenti: il volto dell''avatar non viene rispettato. Usalo solo per immagini senza personaggio.',null,0,null,false,'{"output_format":"png"}',0.03,false,30),
  ('kie','video','google/veo3-fast','Veo 3 Fast','Audio nativo: la battuta va dentro il prompt. Mappatura dei riferimenti da confermare al primo uso.','image_urls',1,'duration',false,'{}',0.50,true,10),
  ('kie','video','kling-3.0/video','Kling 3.0','Primo e ultimo frame, durata 3-15s passata come stringa.','image_urls',2,'duration',true,'{"mode":"pro","sound":true}',0.60,false,20),
  ('kie','video','sora-2-image-to-video','Sora 2 image-to-video','La durata si esprime in fotogrammi (n_frames), non in secondi.','image_urls',1,null,false,'{}',0.80,false,30),
  ('higgsfield','image','higgsfield-ai/soul/standard','Higgsfield Soul','Chiamata REST diretta a platform.higgsfield.ai. Richiede API key + secret.',null,0,null,false,'{"resolution":"720p"}',0.05,false,40)
on conflict (brand, provider, kind, model_id) do nothing;
