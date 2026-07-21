import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, type ToolDef } from "@/lib/agents";
import { startRun, finishRun } from "@/lib/hermes-run";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const BRAND = "onyx";
const ROUTE = "/api/hermes/agents/route";

const TOOL: ToolDef = {
  name: "assegna_agente",
  description: "Sceglie l'agente più adatto al task, o segnala che ne serve uno nuovo.",
  input_schema: {
    type: "object",
    properties: {
      agent_id: { type: "string", description: "id dell'agente scelto tra quelli attivi. Vuoto se nessuno è adatto." },
      confidence: { type: "number", description: "0-100: quanto l'agente scelto è adatto." },
      reason: { type: "string", description: "1-2 frasi: perché quell'agente (o perché nessuno)." },
      need_new_agent: { type: "boolean", description: "true se nessun agente esistente copre bene il task." },
      new_agent_brief: { type: "string", description: "Se need_new_agent: descrizione del bisogno per progettarlo." },
    },
    required: ["agent_id", "confidence", "reason", "need_new_agent"],
  },
};

export async function POST(req: Request) {
  let body: { task_id?: number; title?: string; brief?: string; autonomous?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const supabase = getServerSupabase();
  let title = body.title ?? "";
  let brief = body.brief ?? "";
  if (body.task_id) {
    const t = await supabase.from("hermes_tasks").select("title, brief").eq("id", body.task_id).single();
    if (t.data) { title = (t.data as { title: string }).title; brief = (t.data as { brief: string }).brief ?? ""; }
  }
  if (!title.trim()) return NextResponse.json({ ok: false, error: "Serve un task (task_id o title)" }, { status: 400 });

  const agentsRes = await supabase.from("agent_registry").select("id, display_name, role, area, mission, instructions, enabled").neq("id", "agent-smith");
  const pool = ((agentsRes.data as { id: string; display_name: string; role: string; area: string; mission: string; instructions: string; enabled: boolean }[]) ?? []).filter((a) => a.enabled);

  const runId = await startRun(supabase, { brand: BRAND, task_id: body.task_id ?? null, kind: "agent-route", route: ROUTE, model: "", input_summary: `Routing: ${title}` });
  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) { await finishRun(supabase, runId, { status: "error", error: "API key mancante" }); return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 }); }
  const model = modelForTier("fast", config.model || ""); // routing = decisione rapida

  const rosterCtx = pool.length
    ? pool.map((a) => `- ${a.id} · ${a.display_name} (${a.role}, area ${a.area}): ${a.mission}`).join("\n")
    : "(nessun agente attivo)";
  const system = "Sei il router di Hermes: assegni ogni task all'agente specialista giusto. Preferisci sempre un agente esistente adatto; segnala need_new_agent solo se davvero nessuno copre il compito. In italiano.";
  const userMsg = `AGENTI ATTIVI:\n${rosterCtx}\n\nTASK:\nTitolo: ${title}\nBrief: ${brief || "(nessuno)"}\n\nScegli l'agente migliore o indica che ne serve uno nuovo.`;

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: TOOL, maxTokens: 700 });
  if (!r.ok || !r.input) { await finishRun(supabase, runId, { status: "error", model, input_tokens: r.inTok || null, output_tokens: r.outTok || null, error: r.error ?? "Routing fallito" }); return NextResponse.json({ ok: false, error: r.error ?? "Routing fallito" }, { status: 502 }); }
  const p = r.input as { agent_id?: string; confidence?: number; reason?: string; need_new_agent?: boolean; new_agent_brief?: string };

  const chosen = pool.find((a) => a.id === p.agent_id)?.id ?? "";
  const confidence = Math.max(0, Math.min(100, Number(p.confidence ?? 0)));
  const needNew = p.need_new_agent === true || (!chosen && confidence < 50);

  // assegna al task se abbiamo un task_id e un agente scelto
  if (body.task_id && chosen) {
    await supabase.from("hermes_tasks").update({ agent: chosen, updated_at: new Date().toISOString() }).eq("id", body.task_id);
  }

  await finishRun(supabase, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: `${chosen ? `Assegnato a ${chosen} (conf. ${confidence})` : "Nessun agente adatto"} — ${p.reason ?? ""}` });

  // autonomia: se non c'è agente adatto, l'Officina ne progetta uno (parte spento)
  let spawned: string | null = null;
  if (needNew) {
    const brief2 = (p.new_agent_brief || `${title}. ${brief}`).trim();
    await supabase.from("hermes_events").insert({ brand: BRAND, kind: "escalation", title: `Serve un nuovo agente per: ${title.slice(0, 60)}`, body: p.reason ?? "" });
    if (body.autonomous) {
      try {
        const origin = new URL(req.url).origin;
        const dr = await fetch(`${origin}/api/hermes/agents/design`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ need: brief2 }) });
        const dj = await dr.json();
        if (dj.ok) spawned = dj.agent_id ?? dj.reused ?? null;
      } catch { /* la progettazione resta manuale */ }
    }
  }

  return NextResponse.json({ ok: true, agent_id: chosen || null, confidence, reason: p.reason ?? "", need_new_agent: needNew, new_agent_brief: p.new_agent_brief ?? null, spawned });
}
