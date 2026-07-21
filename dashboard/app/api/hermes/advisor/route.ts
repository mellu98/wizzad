import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, type ToolDef } from "@/lib/agents";

export const dynamic = "force-dynamic";
export const maxDuration = 45;
const BRAND = "onyx";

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
  const supabase = getServerSupabase();
  const [runsRes, eventsRes, tasksRes, agentsRes] = await Promise.all([
    supabase.from("hermes_runs").select("kind, status, model, total_tokens, cost_eur, error, output_summary, started_at").eq("brand", BRAND).order("started_at", { ascending: false }).limit(15),
    supabase.from("hermes_events").select("kind, title, body, created_at").eq("brand", BRAND).order("created_at", { ascending: false }).limit(10),
    supabase.from("hermes_tasks").select("status").eq("brand", BRAND),
    supabase.from("agent_registry").select("id, enabled").neq("id", "agent-smith"),
  ]);
  const runs = (runsRes.data as { kind: string; status: string; model: string | null; total_tokens: number | null; cost_eur: number | null; error: string | null; output_summary: string | null; started_at: string }[]) ?? [];
  const events = (eventsRes.data as { kind: string; title: string; body: string | null }[]) ?? [];
  const tasks = (tasksRes.data as { status: string }[]) ?? [];
  const agents = (agentsRes.data as { id: string; enabled: boolean }[]) ?? [];

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return NextResponse.json({ ok: false, error: "API key mancante" }, { status: 400 });
  const model = modelForTier("fast", config.model || "");

  const counts = tasks.reduce<Record<string, number>>((a, t) => { a[t.status] = (a[t.status] ?? 0) + 1; return a; }, {});
  const runsCtx = runs.map((r) => `- ${r.kind} [${r.status}] ${r.model ?? ""} ${r.total_tokens ?? 0}tok €${Number(r.cost_eur ?? 0).toFixed(4)}${r.error ? ` ERR:${r.error}` : ""} — ${(r.output_summary ?? "").slice(0, 120)}`).join("\n");
  const evCtx = events.map((e) => `- (${e.kind}) ${e.title}${e.body ? `: ${e.body.slice(0, 80)}` : ""}`).join("\n");
  const system = "Sei l'Osservatore di Hermes: un sotto-agente che guarda l'attività dell'orchestratore e aiuta il CEO a capire cosa succede e a migliorarlo. Concreto, in italiano, niente fronzoli.";
  const userMsg =
    `TASK per stato: ${JSON.stringify(counts)}\nAGENTI: ${agents.length} (${agents.filter((a) => a.enabled).length} attivi)\n\n` +
    `ULTIME ESECUZIONI:\n${runsCtx || "(nessuna)"}\n\nULTIMI EVENTI:\n${evCtx || "(nessuno)"}\n\n` +
    `Descrivi cosa sta facendo Hermes e proponi miglioramenti concreti (errori ricorrenti, costi, agenti mancanti o da allenare, colli di bottiglia).`;

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: TOOL, maxTokens: 1200 });
  if (!r.ok || !r.input) return NextResponse.json({ ok: false, error: r.error ?? "Osservazione fallita" }, { status: 502 });
  const p = r.input as { cosa_sta_facendo?: string; suggerimenti?: { titolo: string; dettaglio: string; priorita?: string }[] };
  return NextResponse.json({ ok: true, cosa: p.cosa_sta_facendo ?? "", suggerimenti: p.suggerimenti ?? [] });
}
