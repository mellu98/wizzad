export const HERMES_AREAS = [
  "mission", "agents", "planning", "finance", "commerce", "fulfillment",
  "marketing", "integrations", "data", "knowledge", "system",
] as const;

export type HermesArea = (typeof HERMES_AREAS)[number];
export type JsonObject = Record<string, unknown>;

export const TOOL_NAMES = [
  "read_records", "create_agent", "update_agent", "create_task", "update_task",
  "set_task_status", "complete_task", "archive_task", "create_run", "update_run",
  "create_run_step", "finish_run_step", "audit_tasks",
] as const;

export type HermesToolName = (typeof TOOL_NAMES)[number];

export type HermesToolCall = { name: HermesToolName; input: JsonObject };
export type VerifiedResult = { ok: true; operation: HermesToolName; verified: true; data: unknown };

export const TASK_STATUSES = ["todo", "in_progress", "review", "blocked", "done", "cancelled", "archived"] as const;
export const AGENT_STATUSES = ["live", "configured", "planned", "paused"] as const;
export const RUN_STATUSES = ["running", "done", "error"] as const;
export const STEP_STATUSES = ["running", "done", "error", "skipped"] as const;

export const TASK_TRANSITIONS: Record<string, readonly string[]> = {
  todo: ["in_progress", "blocked", "cancelled", "archived"],
  in_progress: ["review", "blocked", "done", "cancelled"],
  review: ["in_progress", "blocked", "done"],
  blocked: ["todo", "in_progress", "cancelled", "archived"],
  done: ["archived"],
  cancelled: ["todo", "archived"],
  archived: [],
};

export function isRecord(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseToolCall(value: unknown): HermesToolCall {
  if (!isRecord(value) || typeof value.name !== "string" || !TOOL_NAMES.includes(value.name as HermesToolName)) {
    throw new Error("Operazione Hermes non consentita");
  }
  const input = value.input;
  if (!isRecord(input)) throw new Error("Input tool non valido");
  const forbidden = ["sql", "query", "table", "table_name", "column", "columns"];
  if (forbidden.some((key) => key in input)) throw new Error("SQL, tabelle e colonne libere non sono consentiti");
  return { name: value.name as HermesToolName, input };
}

export function stringField(input: JsonObject, key: string, options: { required?: boolean; max?: number } = {}) {
  const value = input[key];
  if (value == null && !options.required) return undefined;
  if (typeof value !== "string" || !value.trim()) throw new Error(`${key} deve essere una stringa non vuota`);
  const clean = value.trim();
  if (clean.length > (options.max ?? 4000)) throw new Error(`${key} supera la lunghezza massima`);
  return clean;
}

export function idField(input: JsonObject, key = "id") {
  const value = input[key];
  if ((typeof value !== "number" && typeof value !== "string") || String(value).length > 100) {
    throw new Error(`${key} non valido`);
  }
  return value;
}

export function enumField<T extends readonly string[]>(input: JsonObject, key: string, values: T, required = false): T[number] | undefined {
  const value = input[key];
  if (value == null && !required) return undefined;
  if (typeof value !== "string" || !values.includes(value)) throw new Error(`${key} non valido`);
  return value as T[number];
}

export function optionalJson(input: JsonObject, key: string) {
  const value = input[key];
  if (value == null) return undefined;
  if (!isRecord(value)) throw new Error(`${key} deve essere un oggetto JSON`);
  return value;
}
