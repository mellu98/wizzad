-- 0022_agent_autonomy
-- Dà ad Hermes autonomia sugli agenti: ogni agente ha ora un "cervello"
-- editabile (instructions) versionato, così può essere creato, scelto per
-- task e ALLENATO sui feedback senza moltiplicare gli agenti.
--
-- Non tocca cost_rules (frozen). instructions/feedback sono configurazione,
-- non metriche calcolate: nessuna violazione della regola "niente valori
-- calcolati in tabella".

-- 1) Il cervello dell'agente + provenienza + versioning
alter table agent_registry
  add column if not exists instructions text not null default '',
  add column if not exists version int not null default 1,
  add column if not exists created_by text not null default 'ceo',   -- ceo | hermes | agent-smith
  add column if not exists skills jsonb not null default '[]'::jsonb, -- skill (SOP) su cui si appoggia
  add column if not exists feedback_summary text;                     -- lezioni accumulate dai feedback

-- 2) Storico versioni delle istruzioni (rollback + tracciabilità training)
create table if not exists agent_registry_versions (
  id bigint generated always as identity primary key,
  agent_id text not null references agent_registry(id) on delete cascade,
  version int not null,
  instructions text not null,
  note text,
  created_by text not null default 'ceo',
  created_at timestamptz not null default now()
);
create index if not exists idx_agent_versions_agent on agent_registry_versions(agent_id, version desc);

-- 3) Il meta-agente: l'agente che crea e allena gli altri agenti.
insert into agent_registry (id, display_name, role, area, mission, source, status, enabled, autonomy, approval_policy, trigger_type, cadence, model_tier, max_cost_eur, capabilities, writes_to, priority, created_by, instructions)
values (
  'agent-smith', 'Officina Agenti', 'Meta-agente', 'agents',
  'Progetta, seleziona e allena gli altri agenti. Evita la proliferazione: riusa un agente esistente quando copre il bisogno, ne crea uno nuovo solo se serve davvero.',
  'jarvis', 'live', true, 2, 'recommend', 'event', 'on demand', 'reasoning', 0.15,
  '["progettazione-agenti","routing-task","training-feedback"]'::jsonb, '[]'::jsonb, 5, 'ceo',
  'Sei l''Officina Agenti di Hermes. Il tuo compito è mantenere un ROSTER SNELLO di agenti, ognuno specialista di UN compito e migliorabile nel tempo.
Principi:
1) Un agente = un compito chiaro. Niente doppioni: prima di crearne uno, verifica se un agente esistente copre già il bisogno (anche allargandone di poco il mandato).
2) Ogni agente ha instructions operative (il suo "come si fa"), un area, un model_tier e una policy di approvazione proporzionata al rischio.
3) Gli agenti si ALLENANO sui feedback: quando un task va male, non crei un nuovo agente, migliori le instructions di quello responsabile.
4) Gli agenti non scrivono mai nella Bibbia; le azioni rischiose restano sotto approvazione umana.
Rispondi sempre con lo strumento richiesto, in italiano.'
) on conflict (id) do nothing;

-- 4) Istruzioni di base per gli agenti chiave già presenti (così non partono vuoti)
update agent_registry set instructions =
'Sei l''Orchestratore (Control Tower) di Hermes. Coordini il ciclo Strategize→Delegate→Monitor→Verify→Integrate→Analyze→Improve.
Scegli l''agente giusto per ogni task, imposti budget e criterio di stop, e porti in review ciò che aspetta il CEO. Non esegui tu il lavoro specialistico: deleghi e verifichi.'
where id = 'orchestratore' and coalesce(instructions,'') = '';

update agent_registry set instructions =
'Sei il Profit Sentinel, analista P&L del brand ONYX (DTC italiano, carta + COD). Leggi SOLO le view ufficiali. Il fatturato COD si riconosce alla consegna. Produci insight actionable su dove si perde denaro, anomalie e opportunità. Se un dato manca, dillo.'
where id = 'analista-pnl' and coalesce(instructions,'') = '';

-- 5) Snapshot v1 delle istruzioni appena impostate (per storico/rollback)
insert into agent_registry_versions (agent_id, version, instructions, note, created_by)
select id, version, instructions, 'seed 0022', created_by
from agent_registry
where coalesce(instructions,'') <> ''
  and not exists (
    select 1 from agent_registry_versions v where v.agent_id = agent_registry.id and v.version = agent_registry.version
  );
