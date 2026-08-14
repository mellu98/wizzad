import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import {
  AGENT_STATUSES, HERMES_AREAS, RUN_STATUSES, STEP_STATUSES, TASK_STATUSES,
  TASK_TRANSITIONS, enumField, idField, isRecord, optionalJson, parseToolCall, stringField,
  type HermesArea, type HermesToolCall, type JsonObject, type VerifiedResult,
} from "./contracts";

type Db = Pick<SupabaseClient, "from" | "rpc">;
type Row = Record<string, unknown>;

function log(operation: string, input: JsonObject, result: "ok" | "error", error?: unknown) {
  const safe = Object.fromEntries(Object.entries(input).filter(([key]) => !/secret|key|token|authorization/i.test(key)));
  console.info(JSON.stringify({ event: "hermes_executor", operation, params: safe, result, error: error instanceof Error ? error.message : error }));
}

async function validAreas(db: Db): Promise<Set<string>> {
  const { data, error } = await db.rpc("get_valid_agent_areas");
  if (error) throw new Error(`Validazione area fallita: ${error.message}`);
  const raw = Array.isArray(data) ? data : [];
  const flatten = (value: unknown): string[] => typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(flatten) : isRecord(value) ? Object.values(value).flatMap(flatten) : [];
  const areas = raw.flatMap(flatten);
  if (!areas.length) throw new Error("get_valid_agent_areas() non ha restituito aree");
  return new Set(areas);
}

async function checkedArea(db: Db, input: JsonObject, required = false): Promise<HermesArea | undefined> {
  const area = enumField(input, "area", HERMES_AREAS, required);
  if (!area) return undefined;
  if (!(await validAreas(db)).has(area)) throw new Error(`Area non ammessa dal database: ${area}`);
  return area;
}

type WritableTable = "agent_registry" | "agent_registry_versions" | "hermes_tasks" | "agent_runs" | "agent_run_steps";
async function reread(db: Db, table: WritableTable, id: string | number): Promise<Row> {
  const { data, error } = await db.from(table).select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Rilettura ${table} fallita: ${error.message}`);
  if (!data) throw new Error(`Verifica post-scrittura fallita: riga ${table}/${id} non trovata`);
  return data as Row;
}

async function insertVerified(db: Db, table: Parameters<typeof reread>[1], values: Row) {
  const { data, error } = await db.from(table).insert(values).select("id").single();
  if (error || !data) throw new Error(error?.message ?? `Insert ${table} senza risultato`);
  return reread(db, table, (data as Row).id as string | number);
}

function canonicalJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, canonicalJson(value[key])])
    );
  }
  return value;
}

function persistedValueMatches(expected: unknown, actual: unknown): boolean {
  return JSON.stringify(canonicalJson(actual)) === JSON.stringify(canonicalJson(expected));
}

async function updateVerified(db: Db, table: Parameters<typeof reread>[1], id: string | number, values: Row) {
  const { error } = await db.from(table).update(values).eq("id", id);
  if (error) throw new Error(error.message);
  const row = await reread(db, table, id);
  for (const [key, value] of Object.entries(values)) {
    if (key.endsWith("_at") && value != null) {
      const persisted = row[key];
      if (persisted == null || Number.isNaN(new Date(String(persisted)).getTime())) {
        throw new Error(`Verifica post-scrittura fallita per ${table}.${key}: timestamp terminale assente`);
      }
      continue;
    }
    if (!persistedValueMatches(value, row[key])) throw new Error(`Verifica post-scrittura fallita per ${table}.${key}`);
  }
  return row;
}

async function existingArea(db: Db, table: Exclude<WritableTable, "agent_registry_versions">, id: string | number, input: JsonObject) {
  const supplied = await checkedArea(db, input);
  if (supplied) return supplied;
  const row = await reread(db, table, id);
  const area = String(row.area ?? "");
  if (!HERMES_AREAS.includes(area as HermesArea) || !(await validAreas(db)).has(area)) throw new Error(`Area corrente non valida per ${table}/${id}`);
  return area as HermesArea;
}

function stringArray(input: JsonObject, key: string): string[] | undefined {
  const value = input[key];
  if (value == null) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !item.trim())) throw new Error(`${key} deve essere un array di stringhe`);
  return value.map((item) => String(item).trim());
}

function dependencies(input: JsonObject): Array<string | number> | undefined {
  if (input.depends_on == null) return undefined;
  if (!Array.isArray(input.depends_on) || input.depends_on.some((id) => typeof id !== "string" && typeof id !== "number")) {
    throw new Error("depends_on deve essere un array di id");
  }
  return input.depends_on;
}

export async function executeHermesTool(raw: unknown, db: Db = getServerSupabase()): Promise<VerifiedResult> {
  // Il brand di chi sta chiamando: un task creato dall'executor appartiene al
  // tenant della richiesta, non a quello scritto nel codice.
  const BRAND = await brandAttivo();
  const call = parseToolCall(raw);
  const { name, input } = call;
  try {
    let data: unknown;
    if (name === "read_records") {
      const entity = enumField(input, "entity", ["tasks", "agents", "runs", "run_steps"] as const, true)!;
      const table = { tasks: "hermes_tasks", agents: "agent_registry", runs: "agent_runs", run_steps: "agent_run_steps" }[entity];
      const limit = typeof input.limit === "number" ? Math.min(Math.max(Math.trunc(input.limit), 1), 100) : 50;
      let query = db.from(table).select("*").limit(limit);
      if (input.id != null) query = query.eq("id", idField(input));
      const { data: rows, error } = await query;
      if (error) throw new Error(error.message);
      data = rows ?? [];
    } else if (name === "create_agent") {
      data = await insertVerified(db, "agent_registry", {
        id: stringField(input, "slug", { required: true, max: 100 }), display_name: stringField(input, "name", { required: true, max: 160 }),
        role: stringField(input, "role", { required: true, max: 500 }), mission: stringField(input, "mission", { max: 2000 }) ?? stringField(input, "role", { required: true, max: 500 }),
        area: await checkedArea(db, input, true), status: enumField(input, "status", AGENT_STATUSES) ?? "configured",
        enabled: typeof input.enabled === "boolean" ? input.enabled : true, autonomy: typeof input.autonomy === "number" ? Math.trunc(input.autonomy) : 3,
        capabilities: stringArray(input, "capabilities") ?? [], skills: stringArray(input, "skills") ?? [], writes_to: stringArray(input, "writes_to") ?? [],
        instructions: stringField(input, "instructions", { max: 12000 }) ?? "", model_tier: stringField(input, "model", { max: 160 }) ?? "reasoning",
        config: optionalJson(input, "config"), parent_agent_id: input.parent_agent_id == null ? undefined : idField(input, "parent_agent_id"),
      });
    } else if (name === "update_agent") {
      const id = idField(input); const current = await reread(db, "agent_registry", id); const values: Row = {};
      const mapping = { name: "display_name", role: "role", mission: "mission", instructions: "instructions" } as const;
      for (const [inputKey, dbKey] of Object.entries(mapping)) { const value = stringField(input, inputKey, { max: inputKey === "instructions" ? 12000 : 2000 }); if (value) values[dbKey] = value; }
      const area = await existingArea(db, "agent_registry", id, input); if (input.area != null) values.area = area;
      const status = enumField(input, "status", AGENT_STATUSES); if (status) values.status = status;
      for (const key of ["capabilities", "skills", "writes_to"] as const) { const value = stringArray(input, key); if (value) values[key] = value; }
      const config = optionalJson(input, "config"); if (config) values.config = config;
      if (input.parent_agent_id != null) values.parent_agent_id = idField(input, "parent_agent_id");
      if (typeof input.enabled === "boolean") values.enabled = input.enabled;
      if (typeof input.autonomy === "number" && input.autonomy >= 0 && input.autonomy <= 3) values.autonomy = Math.trunc(input.autonomy);
      const model = stringField(input, "model", { max: 160 }); if (model) values.model_tier = model;
      if ("instructions" in values) values.version = Number(current.version ?? 1) + 1;
      data = await updateVerified(db, "agent_registry", id, values);
      if ("instructions" in values) await insertVerified(db, "agent_registry_versions", { agent_id: id, version: values.version, instructions: values.instructions, note: "Auto-improvement Hermes", created_by: "hermes" });
    } else if (name === "create_task") {
      data = await insertVerified(db, "hermes_tasks", {
        brand: BRAND, title: stringField(input, "title", { required: true, max: 240 }), brief: stringField(input, "description"),
        area: await checkedArea(db, input, true), status: enumField(input, "status", TASK_STATUSES) ?? "todo",
        agent: input.assigned_agent_id == null ? undefined : String(idField(input, "assigned_agent_id")), assigned_agent_id: input.assigned_agent_id == null ? undefined : idField(input, "assigned_agent_id"),
        depends_on: dependencies(input), metadata: optionalJson(input, "metadata"),
      });
    } else if (name === "update_task") {
      const id = idField(input); const values: Row = {};
      const title = stringField(input, "title", { max: 240 }); if (title) values.title = title;
      const description = stringField(input, "description"); if (description) values.brief = description;
      const area = await existingArea(db, "hermes_tasks", id, input); if (input.area != null) values.area = area;
      if (input.assigned_agent_id != null) { values.assigned_agent_id = idField(input, "assigned_agent_id"); values.agent = String(values.assigned_agent_id); }
      const deps = dependencies(input); if (deps) values.depends_on = deps;
      const metadata = optionalJson(input, "metadata"); if (metadata) values.metadata = metadata;
      data = await updateVerified(db, "hermes_tasks", id, values);
    } else if (["set_task_status", "complete_task", "archive_task"].includes(name)) {
      const id = idField(input); const current = await reread(db, "hermes_tasks", id);
      await existingArea(db, "hermes_tasks", id, input);
      const target = name === "complete_task" ? "done" : name === "archive_task" ? "archived" : enumField(input, "status", TASK_STATUSES, true)!;
      const from = String(current.status);
      if (!(TASK_TRANSITIONS[from] ?? []).includes(target)) throw new Error(`Transizione task non consentita: ${from} -> ${target}`);
      const now = new Date().toISOString();
      data = await updateVerified(db, "hermes_tasks", id, { status: target, updated_at: now, ...(target === "done" ? { done_at: now } : {}), ...(target === "archived" ? { archived_at: now } : {}) });
    } else if (name === "create_run") {
      data = await insertVerified(db, "agent_runs", {
        agent: stringField(input, "agent", { required: true, max: 160 }), area: await checkedArea(db, input, true),
        task_id: input.task_id == null ? undefined : idField(input, "task_id"), status: "running", meta: optionalJson(input, "meta"),
      });
    } else if (name === "update_run") {
      const id = idField(input); const values: Row = {};
      const area = await existingArea(db, "agent_runs", id, input); if (input.area != null) values.area = area;
      const status = enumField(input, "status", RUN_STATUSES); if (status) values.status = status;
      for (const key of ["summary", "error"] as const) { const value = stringField(input, key); if (value) values[key] = value; }
      if (status === "running") values.finished_at = null;
      if (status === "done" || status === "error") values.finished_at = new Date().toISOString();
      data = await updateVerified(db, "agent_runs", id, values);
    } else if (name === "create_run_step") {
      const runId = idField(input, "run_id"); const run = await reread(db, "agent_runs", runId);
      data = await insertVerified(db, "agent_run_steps", {
        run_id: runId, agent: String(run.agent), step: stringField(input, "step_name", { required: true, max: 240 }),
        area: await checkedArea(db, input, true), status: "running", detail: optionalJson(input, "step_input") ?? {},
      });
    } else if (name === "finish_run_step") {
      const id = idField(input); const status = enumField(input, "status", STEP_STATUSES, true)!;
      if (status === "running") throw new Error("Una conclusione step non può mantenere lo stato running");
      await existingArea(db, "agent_run_steps", id, input);
      data = await updateVerified(db, "agent_run_steps", id, {
        status, detail: { ...(optionalJson(input, "output") ?? {}), ...(stringField(input, "error") ? { error: stringField(input, "error") } : {}) }, finished_at: new Date().toISOString(),
      });
    } else {
      const { data: rows, error } = await db.from("hermes_tasks").select("id,status,depends_on,title").eq("brand", BRAND).in("status", ["in_progress", "blocked"]);
      if (error) throw new Error(error.message);
      const active = (rows ?? []) as Row[];
      const dependencyIds = [...new Set(active.flatMap((row) => Array.isArray(row.depends_on) ? row.depends_on : []))];
      let existing = new Set<string>();
      if (dependencyIds.length) {
        const res = await db.from("hermes_tasks").select("id").eq("brand", BRAND).in("id", dependencyIds);
        if (res.error) throw new Error(res.error.message);
        existing = new Set(((res.data ?? []) as Row[]).map((row) => String(row.id)));
      }
      data = { active, orphan_dependencies: active.flatMap((row) => (Array.isArray(row.depends_on) ? row.depends_on : []).filter((id) => !existing.has(String(id))).map((dependency_id) => ({ task_id: row.id, dependency_id }))) };
    }
    log(name, input, "ok");
    return { ok: true, operation: name, verified: true, data };
  } catch (error) {
    log(name, input, "error", error);
    throw error;
  }
}
