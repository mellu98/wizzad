import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, type ToolDef } from "@/lib/agents";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const IMPLEMENTED_GUARDRAILS = [
  "capability gate obbligatorio tramite task-queue-manager",
  "massimo 3 task per piano",
  "Task-Executor con accesso reale ai tool DB",
  "proof-of-execution verificata sul database",
  "budget massimo 50.000 token per run",
  "massimo 2 retry",
  "report operativo a una riga",
] as const;

type AdvisorSuggestion = { titolo: string; dettaglio: string; priorita?: string };

function isAlreadyImplemented(suggestion: AdvisorSuggestion): boolean {
  const text = `${suggestion.titolo} ${suggestion.dettaglio}`.toLowerCase();
  return [
    /capabilit(?:y|à).*(?:gate|check)|(?:gate|check).*capabilit/,
    /(?:scope|pian[oi]).*(?:3|tre|4|quattro).*(?:step|task)|(?:3|tre|4|quattro).*(?:step|task).*(?:pian|scope)/,
    /task[- ]?executor|agente.*executor.*(?:db|database|task)/,
    /proof[- ]?of[- ]?execution|verific.*(?:scrittura|database|db)/,
    /(?:token|budget).*(?:50\s?k|50\.000|50000)|(?:50\s?k|50\.000|50000).*(?:token|budget)/,
    /retry.*(?:2|due|3|tre)|(?:2|due|3|tre).*retry/,
    /report.*(?:una riga|1 riga|one.line|semplice)/,
  ].some((pattern) => pattern.test(text));
}

const TOOL: ToolDef = {
  name: "osserva_hermes",
  description: "Descrive cosa sta facendo Hermes ora e propone miglioramenti concreti.",
  input_schema: {
    type: "object",
    properties: {
      cosa_sta_facendo: { type: "string", description: "2-4 frasi: cosa sta facendo Hermes in questo momento, in chiaro." },
      suggerimenti: {
        type: "array", description: "1-4 miglioramenti concreti per Hermes (processo, agenti, costi, qualità).",
        items: { type: "object", properties: { titolo: { type: "string" }, dettaglio: { type: "string" }, priorita: { type: "string", description: "alta|media|bassa" } }, required: ["titolo", "dettaglio"] },
      },
    },
    required: ["cosa_sta_facendo", "suggerimenti"],
  },
};

export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const since = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
  const [runsRes, eventsRes, tasksRes, agentsRes] = await Promise.all([
    supabase.from("hermes_runs").select("kind, status, model, total_tokens, cost_eur, error, output_summary, started_at").eq("brand", BRAND).gte("started_at", since).order("started_at", { ascending: false }).limit(15),
    supabase.from("hermes_events").select("kind, title, body, created_at").eq("brand", BRAND).gte("created_at", since).order("created_at", { ascending: false }).limit(10),
    supabase.from("hermes_tasks").select("status").eq("brand", BRAND).in("status", ["todo", "in_progress", "review", "blocked"]).is("archived_at", null),
    supabase.from("agent_registry").select("id, enabled, status, capabilities").neq("id", "agent-smith"),
  ]);
  const runs = (runsRes.data as { kind: string; status: string; model: string | null; total_tokens: number | null; cost_eur: number | null; error: string | null; output_summary: string | null; started_at: string }[]) ?? [];
  const events = (eventsRes.data as { kind: string; title: string; body: string | null }[]) ?? [];
  const tasks = (tasksRes.data as { status: string }[]) ?? [];
  const agents = (agentsRes.data as { id: string; enabled: boolean; status: string | null; capabilities: string[] | null }[]) ?? [];

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return NextResponse.json({ ok: false, error: "API key mancante" }, { status: 400 });
  const model = modelForTier("fast", config.model || "");

  const counts = tasks.reduce<Record<string, number>>((a, t) => { a[t.status] = (a[t.status] ?? 0) + 1; return a; }, {});
  const runsCtx = runs.map((r) => `- ${r.kind} [${r.status}] ${r.model ?? ""} ${r.total_tokens ?? 0}tok €${Number(r.cost_eur ?? 0).toFixed(4)}${r.error ? ` ERR:${r.error}` : ""} — ${(r.output_summary ?? "").slice(0, 120)}`).join("\n");
  const evCtx = events.map((e) => `- (${e.kind}) ${e.title}${e.body ? `: ${e.body.slice(0, 80)}` : ""}`).join("\n");
  const system = "Sei l'Osservatore di Hermes. Analizza soltanto evidenze correnti fornite nel messaggio. I dati storici non dimostrano un problema attuale. Non proporre mai funzionalità elencate come GIÀ IMPLEMENTATE. Se non emerge un nuovo problema concreto, restituisci suggerimenti vuoti. Non trasformare task cancellati o vecchi picchi di costo in lavoro da riaprire. Concreto, in italiano, niente fronzoli.";
  const userMsg =
    `TASK ATTIVI per stato: ${JSON.stringify(counts)}\nAGENTI: ${agents.length} (${agents.filter((a) => a.enabled).length} attivi)\nGIÀ IMPLEMENTATO (non suggerire): ${IMPLEMENTED_GUARDRAILS.join("; ")}\n\n` +
    `ULTIME ESECUZIONI:\n${runsCtx || "(nessuna)"}\n\nULTIMI EVENTI:\n${evCtx || "(nessuno)"}\n\n` +
    `Descrivi cosa sta facendo Hermes adesso. Proponi solo miglioramenti nuovi, sostenuti da almeno una delle esecuzioni o degli eventi recenti riportati. Nessuna evidenza corrente = nessun suggerimento.`;

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: TOOL, maxTokens: 1200 });
  if (!r.ok || !r.input) return NextResponse.json({ ok: false, error: r.error ?? "Osservazione fallita" }, { status: 502 });
  const p = r.input as { cosa_sta_facendo?: string; suggerimenti?: AdvisorSuggestion[] };
  const suggestions = (p.suggerimenti ?? []).filter((suggestion) => !isAlreadyImplemented(suggestion));
  return NextResponse.json({
    ok: true,
    cosa: p.cosa_sta_facendo ?? "",
    suggerimenti: suggestions,
    policy_implementate: IMPLEMENTED_GUARDRAILS,
    finestra_analisi_ore: 6,
  });
}
