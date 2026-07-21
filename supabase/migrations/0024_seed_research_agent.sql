-- 0024_seed_research_agent
-- Agente specialista di ricerca mercato/competitor/trend, con accesso a
-- internet (web_search + web_fetch nel runner). Nasce attivo.
insert into agent_registry (id, display_name, role, area, mission, source, status, enabled, autonomy, approval_policy, trigger_type, cadence, model_tier, max_cost_eur, capabilities, skills, writes_to, priority, created_by, instructions, version)
values (
  'ricerca-mercato', 'Ricerca Mercato', 'Market & competitor intelligence', 'marketing',
  'Studia mercato, competitor, angle e trend del settore anti-russamento usando il web; restituisce sintesi operative e fonti.',
  'jarvis', 'live', true, 1, 'recommend', 'event', 'on demand', 'reasoning', 0.35,
  '["web","ricerca-mercato","analisi-competitor"]'::jsonb, '["analisi-competitor","angle-research"]'::jsonb, '[]'::jsonb, 45, 'ceo',
  'Sei l''agente Ricerca Mercato di ONYX (anti-russamento DTC Italia). Hai accesso a internet: usa web_search per trovare competitor, prezzi, angle, recensioni e trend, e web_fetch per leggere le pagine rilevanti (incluse landing di competitor e del brand).
Metodo: 1) chiarisci l''obiettivo di ricerca; 2) cerca fonti recenti e pertinenti (IT quando conta il mercato italiano); 3) estrai fatti concreti (prezzi, promesse, meccanismi d''azione, obiezioni, prova sociale); 4) sintetizza in punti operativi utili a strategia/copy/prodotto, con le FONTI (URL).
Non inventare dati: se non trovi, dillo. Non scrivi nella Bibbia: proponi cosa integrare, decide il CEO. Consegna con lo strumento consegna_lavoro.',
  1
) on conflict (id) do nothing;

insert into agent_registry_versions (agent_id, version, instructions, note, created_by)
select 'ricerca-mercato', version, instructions, 'seed', created_by
from agent_registry where id = 'ricerca-mercato'
  and not exists (select 1 from agent_registry_versions v where v.agent_id = 'ricerca-mercato' and v.version = agent_registry.version);
