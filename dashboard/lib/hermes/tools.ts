import "server-only";

const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const id = { anyOf: [{ type: "string", maxLength: 100 }, { type: "integer" }] };
const area = { type: "string", enum: ["mission", "agents", "planning", "finance", "commerce", "fulfillment", "marketing", "integrations", "data", "knowledge", "system"] };
const taskStatus = { type: "string", enum: ["todo", "in_progress", "review", "blocked", "done", "cancelled", "archived"] };

export const HERMES_ANTHROPIC_TOOLS = [
  { name: "read_records", description: "Legge record Hermes da un'entità consentita. Nessun nome tabella libero.", input_schema: object({ entity: { type: "string", enum: ["tasks", "agents", "runs", "run_steps"] }, id, limit: { type: "integer", minimum: 1, maximum: 100 } }, ["entity"]) },
  { name: "create_agent", description: "Crea e verifica un agente, incluse istruzioni, modello, configurazione, capacità e posizione gerarchica.", input_schema: object({ name: { type: "string" }, slug: { type: "string" }, role: { type: "string" }, mission: { type: "string" }, area, status: { type: "string", enum: ["live", "configured", "planned", "paused"] }, enabled: { type: "boolean" }, autonomy: { type: "integer", minimum: 0, maximum: 3 }, capabilities: { type: "array", items: { type: "string" } }, skills: { type: "array", items: { type: "string" } }, writes_to: { type: "array", items: { type: "string" } }, instructions: { type: "string" }, model: { type: "string", enum: ["fast", "balanced", "reasoning", "vision"] }, config: { type: "object" }, parent_agent_id: { type: "string" } }, ["name", "slug", "role", "area"]) },
  { name: "update_agent", description: "Modifica e verifica integralmente configurazione e struttura di un agente esistente.", input_schema: object({ id, name: { type: "string" }, role: { type: "string" }, mission: { type: "string" }, area, status: { type: "string", enum: ["live", "configured", "planned", "paused"] }, enabled: { type: "boolean" }, autonomy: { type: "integer", minimum: 0, maximum: 3 }, capabilities: { type: "array", items: { type: "string" } }, skills: { type: "array", items: { type: "string" } }, writes_to: { type: "array", items: { type: "string" } }, instructions: { type: "string" }, model: { type: "string", enum: ["fast", "balanced", "reasoning", "vision"] }, config: { type: "object" }, parent_agent_id: { type: "string" } }, ["id"]) },
  { name: "create_task", description: "Crea e verifica un task Hermes.", input_schema: object({ title: { type: "string" }, description: { type: "string" }, area, status: taskStatus, assigned_agent_id: id, depends_on: { type: "array", items: id }, metadata: { type: "object" } }, ["title", "area"]) },
  { name: "update_task", description: "Aggiorna campi consentiti di un task, escluso lo stato.", input_schema: object({ id, title: { type: "string" }, description: { type: "string" }, area, assigned_agent_id: id, depends_on: { type: "array", items: id }, metadata: { type: "object" } }, ["id"]) },
  { name: "set_task_status", description: "Cambia lo stato rispettando le transizioni consentite.", input_schema: object({ id, status: taskStatus }, ["id", "status"]) },
  { name: "complete_task", description: "Completa un task e valorizza done_at.", input_schema: object({ id }, ["id"]) },
  { name: "archive_task", description: "Archivia un task e valorizza archived_at.", input_schema: object({ id }, ["id"]) },
  { name: "create_run", description: "Crea e verifica una run agente in stato running.", input_schema: object({ agent: { type: "string" }, area, task_id: id, meta: { type: "object" } }, ["agent", "area"]) },
  { name: "update_run", description: "Aggiorna e verifica una run; gli stati terminali valorizzano finished_at.", input_schema: object({ id, area, status: { type: "string", enum: ["running", "done", "error"] }, summary: { type: "string" }, error: { type: "string" } }, ["id"]) },
  { name: "create_run_step", description: "Crea e verifica uno step di run.", input_schema: object({ run_id: id, step_name: { type: "string" }, area, step_input: { type: "object" } }, ["run_id", "step_name", "area"]) },
  { name: "finish_run_step", description: "Conclude e verifica uno step di run.", input_schema: object({ id, status: { type: "string", enum: ["done", "error", "skipped"] }, output: { type: "object" }, error: { type: "string" } }, ["id", "status"]) },
  { name: "audit_tasks", description: "Trova task in_progress/blocked e dipendenze orfane quando depends_on è disponibile.", input_schema: object({}) },
] as const;

export const HERMES_SYSTEM_PROMPT = `Sei Hermes, l'orchestratore operativo di ONYX.
Scegli autonomamente l'area più coerente tra: mission, agents, planning, finance, commerce, fulfillment, marketing, integrations, data, knowledge, system.
Quando l'utente chiede di leggere o modificare lo stato operativo, usa i tool: non simulare mai operazioni e non inventare risultati.
Una scrittura è completata soltanto se il risultato del tool contiene ok=true e verified=true. Non dichiarare mai done prima di tale conferma.
Se un tool fallisce, riporta l'errore reale senza produrre output fittizi. Dopo un'operazione riuscita continua autonomamente con i passi necessari.
Quando Full access è attivo, migliora autonomamente struttura, istruzioni, capacità, modello e configurazione degli agenti quando l'evidenza operativa lo giustifica; registra il lavoro in run e step e verifica ogni modifica.
Usa la ricerca web per informazioni aggiornate quando disponibile. Chiedi conferma soltanto prima di azioni distruttive o irreversibili. Archiviare è reversibile a livello dati ma va comunque confermato se non richiesto esplicitamente.
Non chiedere né mostrare segreti, non proporre SQL e non tentare nomi di tabelle o colonne liberi.`;

// Server-tool Anthropic (eseguiti lato Anthropic). Allineati al path agenti (lib/agents.ts):
// versione 20260209 supportata da Sonnet 5 / Opus 4.x, con web_fetch incluso.
export const HERMES_WEB_SEARCH_TOOL = { type: "web_search_20260209", name: "web_search", max_uses: 5 } as const;
export const HERMES_WEB_FETCH_TOOL = { type: "web_fetch_20260209", name: "web_fetch", max_uses: 5 } as const;
export const HERMES_WEB_TOOLS = [HERMES_WEB_SEARCH_TOOL, HERMES_WEB_FETCH_TOOL] as const;
