-- Prepara un brand del Supabase LOCALE per il motore della tappa 1.
--
-- Lo lancia `motore.ts prepara` con psql, solo verso 127.0.0.1:54322.
-- Variabili: brand, nome (dell'account, se va creato), tetto (euro al giorno e
-- alla settimana), finto (on/off), risoluzione (720p|1080p, di Gemini Omni).
--
-- Fa sei cose, tutte ripetibili:
--   1. la riga dell'account: senza, la prenotazione del budget non trova il
--      pool e nessuna generazione parte;
--   2. il tetto AI: a zero è fermo, ed è il default;
--   3. il catalogo dei motori, copiato da quello di piattaforma se manca;
--   4. i tre motori parlanti del confronto (Kling Avatar standard e pro,
--      OmniHuman 2.0) e Gemini Omni 1.2 Flash, il motore scelto per le
--      clip, solo su questo brand;
--   5. la risoluzione di Gemini Omni sul brand: quella che chiede il brief
--      (la ripresa unica si allunga solo a 720p);
--   6. solo nel finto, e solo sul brand «simula»: chiavi finte per Claude, Kie
--      ed ElevenLabs dove mancano, così le chiamate partono e la rete finta
--      risponde. Una chiave che c'è già non si tocca e non si legge.

\set ON_ERROR_STOP on

begin;

insert into accounts (brand, name, plan, status, crediti_modo, tipo_attivita, lingua)
values (:'brand', :'nome', 'dev', 'active', 'kie_diretto', 'infobusiness', 'it')
on conflict (brand) do update
  set tipo_attivita = coalesce(accounts.tipo_attivita, excluded.tipo_attivita);

insert into ai_budget (brand, daily_cap, weekly_cap, autonomous, note, origine)
values (:'brand', :tetto, :tetto, false, 'motore tappa 1, solo in locale', 'manuale')
on conflict (brand) do update
  set daily_cap = excluded.daily_cap,
      weekly_cap = excluded.weekly_cap,
      note = excluded.note,
      origine = excluded.origine,
      updated_at = now();

select seed_catalogo_modelli(:'brand') as motori_copiati;

-- I motori che fanno parlare un'immagine su una voce, oltre a InfiniTalk che
-- il catalogo ha già: servono al confronto della tappa 1 (stessa battuta, tre
-- motori insieme). Il catalogo di piattaforma non li ha, quindi si aggiungono
-- al solo brand del motore, spenti a nessuno e predefiniti a nessuno: si usano
-- solo se chiesti per nome. `extra.ruolo = parlante` è ciò che li fa
-- accettare alla presa parlata; `ref_lista` dice che l'immagine va in una
-- lista. La stima è per ~10 secondi di voce, come quella di InfiniTalk, e la
-- prenotazione la scala sulla durata; il costo vero arriva dai crediti Kie.
insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max,
                       duration_field, duration_as_text, duration_min, duration_max,
                       prompt_max, extra, stima, enabled, is_default, sort)
select :'brand', 'kie', 'video', v.model_id, v.label, v.note, v.ref_field, 1,
       v.dfield, false, v.dmin, v.dmax, v.pmax, v.extra::jsonb, v.stima, true, false, v.sort
from (values
  ('kling/ai-avatar-standard', 'Kling Avatar · standard',
   'Presa parlata da immagine e voce (fino a 5 minuti di audio), regia obbligatoria. Circa 10 crediti Kie al secondo: la stima vale 10 secondi.',
   'image_url', null::text, null::int, 300, 5000, '{"ruolo":"parlante"}', 0.46, 41),
  ('kling/ai-avatar-pro', 'Kling Avatar · pro',
   'Come lo standard, resa più fine: circa 20 crediti Kie al secondo. La stima vale 10 secondi.',
   'image_url', null, null, 300, 5000, '{"ruolo":"parlante"}', 0.92, 42),
  ('omnihuman-2-0', 'OmniHuman 2.0',
   'Presa parlata da immagine e voce: l''audio deve durare almeno 4 secondi, la regia al massimo 300 caratteri, marchio spento. Circa 14 crediti Kie al secondo: la stima vale 10 secondi.',
   'image_urls', null, 4, 300, 300, '{"ruolo":"parlante","ref_lista":true,"enable_watermark":false}', 0.64, 43),
  -- Gemini Omni non è un motore «parlante» (non segue un audio dato): la voce
  -- la fa lui, da un preset fissato nel personaggio Omni che ogni clip
  -- richiama in `character_ids`. Il frame va come riferimento in image_urls
  -- (con `first_frame_url` i personaggi non sono ammessi). Durata intera.
  ('google/gemini-omni-flash-1-2', 'Gemini Omni 1.2 Flash',
   'Clip con la voce del motore (audio nativo): volto e voce fissati dal personaggio Omni (character_ids), il frame come riferimento in image_urls. Durata intera da 3 a 15 secondi. 10 crediti Kie al secondo a 1080p: la stima vale 10 secondi.',
   'image_urls', 'duration', 3, 15, 20000, '{"resolution":"1080p","character_field":"character_ids","character_max":2}', 0.46, 44),
  -- L'allungamento di Omni: parte da un task già fatto (sorgente fino a 15
  -- secondi, 360p o 720p) e aggiunge secondi in coda, senza stacco. Quanto
  -- venga fatturato (solo i secondi nuovi o il video intero) la
  -- documentazione non lo dice: la stima copre il caso peggiore.
  ('google/gemini-omni-flash-1-2-extend', 'Gemini Omni 1.2 Flash · allunga',
   'Allunga una clip Omni 1.2 Flash già fatta: da 3 a 10 secondi in più in coda, stessa ripresa. La stima vale il caso peggiore, 25 secondi a 9 crediti Kie al secondo (720p).',
   'image_urls', 'duration', 3, 10, 20000, '{}', 1.05, 45)
) as v(model_id, label, note, ref_field, dfield, dmin, dmax, pmax, extra, stima, sort)
where not exists (
  select 1 from ai_models m
  where m.brand = :'brand' and m.provider = 'kie' and m.kind = 'video' and m.model_id = v.model_id
);

update ai_models
set extra = jsonb_set(extra, '{resolution}', to_jsonb(:'risoluzione'::text))
where brand = :'brand' and provider = 'kie' and kind = 'video'
  and model_id = 'google/gemini-omni-flash-1-2'
  and extra->>'resolution' is distinct from :'risoluzione';

\if :finto
-- Solo sul brand della prova: una chiave finta su un brand vero sembrerebbe
-- «collegato» e la prova vera partirebbe per sbattere contro un 401.
insert into integration_settings (brand, connector, secrets, config)
select :'brand', c, jsonb_build_object('api_key', 'SIMULATO-non-e-una-chiave'), '{}'::jsonb
from unnest(array['claude', 'kie', 'elevenlabs']) as c
where :'brand' = 'simula'
on conflict (brand, connector) do update
  set secrets = integration_settings.secrets || excluded.secrets,
      updated_at = now()
  where not (integration_settings.secrets ? 'api_key');
\endif

commit;

select a.tipo_attivita, b.daily_cap, b.weekly_cap,
       (select count(*) from ai_models m where m.brand = :'brand' and m.enabled) as motori_attivi,
       (select string_agg(i.connector || case when i.secrets ? 'api_key' then ':chiave' else ':vuoto' end, ' ' order by i.connector)
          from integration_settings i where i.brand = :'brand') as collegamenti
from accounts a join ai_budget b using (brand)
where a.brand = :'brand';
