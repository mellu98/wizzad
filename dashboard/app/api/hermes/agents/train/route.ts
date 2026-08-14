import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, callAgentWeb, modelForTier, snapshotAgentVersion, type ToolDef, type AgentRow } from "@/lib/agents";
import { createTask, startRun, finishRun, setTaskStatus } from "@/lib/hermes-run";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const ROUTE = "/api/hermes/agents/train";

const TOOL: ToolDef = {
  name: "migliora_agente",
  description: "Riscrive le istruzioni dell'agente per correggere i problemi emersi dai feedback, senza perdere ciò che funziona.",
  input_schema: {
    type: "object",
    properties: {
      instructions: { type: "string", description: "Le istruzioni COMPLETE e aggiornate dell'agente (il suo system prompt)." },
      changelog: { type: "string", description: "2-4 punti: cosa hai cambiato e perché, in base ai feedback." },
      feedback_summary: { type: "string", description: "Le lezioni chiave accumulate finora (memoria di training)." },
    },
    required: ["instructions", "changelog"],
  },
};

// POST { agent_id, note? }
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { agent_id?: string; note?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.agent_id) return NextResponse.json({ ok: false, error: "agent_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const aRes = await supabase.from("agent_registry").select("*").eq("id", body.agent_id).single();
  if (aRes.error) return NextResponse.json({ ok: false, error: aRes.error.message }, { status: 404 });
  const agent = aRes.data as AgentRow;

  // Materiale per il training. Il feedback del CEO è solo UNA delle fonti:
  // l'agente può migliorarsi da solo partendo dai propri fallimenti reali,
  // dalle skill che ha in dotazione e dalla ricerca sul web.
  const [tasksRes, insRes, runsRes, skillsRes] = await Promise.all([
    supabase.from("hermes_tasks").select("title, status, feedback_rating, feedback_note, output").eq("brand", BRAND).eq("agent", body.agent_id).not("feedback_rating", "is", null).order("updated_at", { ascending: false }).limit(20),
    supabase.from("agent_insights").select("severity, title, body, suggestion").eq("agent", body.agent_id).order("created_at", { ascending: false }).limit(10),
    supabase.from("agent_runs").select("status, summary, error, started_at").eq("brand", BRAND).eq("agent", body.agent_id).order("started_at", { ascending: false }).limit(20),
    supabase.from("hermes_skills").select("name, description, body").limit(40),
  ]);
  const fbTasks = (tasksRes.data as { title: string; status: string; feedback_rating: string | null; feedback_note: string | null; output: string | null }[]) ?? [];
  const insights = (insRes.data as { severity: string; title: string; body: string | null; suggestion: string | null }[]) ?? [];
  const runs = (runsRes.data as { status: string; summary: string | null; error: string | null; started_at: string }[]) ?? [];
  const failures = runs.filter((r) => r.status === "error" && (r.error ?? "").trim());
  const allSkills = (skillsRes.data as { name: string; description: string; body: string | null }[]) ?? [];
  const agentSkills = Array.isArray(agent.skills) ? (agent.skills as unknown[]).map(String) : [];
  const mySkills = allSkills.filter((s) => agentSkills.includes(s.name));

  const taskId = await createTask(supabase, { brand: BRAND, title: `Allena agente: ${agent.display_name}`, brief: "Migliora le istruzioni dell'agente dai feedback.", agent: "agent-smith", status: "in_progress" });
  const runId = await startRun(supabase, { brand: BRAND, task_id: taskId, kind: "agent-train", route: ROUTE, model: "", input_summary: `Training ${agent.id}: ${fbTasks.length} feedback, ${insights.length} insight, ${runs.length} run` });
  const fail = async (msg: string, code: number, model = "", inTok = 0, outTok = 0) => {
    await finishRun(supabase, runId, { status: "error", model, input_tokens: inTok || null, output_tokens: outTok || null, error: msg });
    await setTaskStatus(supabase, taskId, "blocked");
    return NextResponse.json({ ok: false, error: msg }, { status: code });
  };

  // Modalità autonoma: senza feedback l'agente studia sé stesso invece di fermarsi.
  const autonomo = fbTasks.length === 0 && insights.length === 0 && !body.note;

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return fail("Configura la Anthropic API key in Integrazioni → Claude AI", 400);
  const model = modelForTier("reasoning", config.model || "");

  const fbCtx = fbTasks.map((t) => `- [${t.feedback_rating}] ${t.title}${t.feedback_note ? ` — nota: ${t.feedback_note}` : ""}`).join("\n") || "(nessun task con rating)";
  const insCtx = insights.map((i) => `- (${i.severity}) ${i.title}: ${i.body ?? ""}${i.suggestion ? ` → ${i.suggestion}` : ""}`).join("\n") || "(nessun insight)";
  const system = autonomo
    ? "Sei l'Officina Agenti. Nessuno ti ha dato feedback: devi far migliorare l'agente IN AUTONOMIA. " +
      "Parti dall'evidenza reale che hai — i suoi fallimenti registrati, le skill che ha in dotazione, il suo ruolo — " +
      "e usa la ricerca web per capire come si lavora bene in quel ruolo oggi. " +
      "Riscrivi le istruzioni rendendole più operative: procedure concrete, criteri di qualità verificabili, errori da evitare " +
      "(soprattutto quelli che ha già commesso), e uso esplicito delle skill che possiede. " +
      "Non inventare feedback che non esistono. Se non trovi nulla da correggere, migliora comunque la precisione operativa. In italiano."
    : "Sei l'Officina Agenti: alleni un agente specialista migliorando le sue istruzioni sui feedback, senza smontare ciò che già funziona. Mantieni il formato e lo scopo; correggi i problemi concreti. In italiano.";
  const userMsg =
    `AGENTE: ${agent.display_name} (${agent.role}, area ${agent.area})\n\n` +
    `ISTRUZIONI ATTUALI (v${agent.version}):\n${agent.instructions}\n\n` +
    (agent.feedback_summary ? `MEMORIA DI TRAINING:\n${agent.feedback_summary}\n\n` : "") +
    `FEEDBACK SUI TASK:\n${fbCtx}\n\nINSIGHT:\n${insCtx}\n\n` +
    `FALLIMENTI REALI REGISTRATI (${failures.length}):\n${failures.slice(0, 8).map((f) => `- ${f.error}`).join("\n") || "(nessuno)"}\n\n` +
    `SKILL IN DOTAZIONE:\n${mySkills.map((s) => `### ${s.name}: ${s.description}\n${(s.body ?? "").slice(0, 1200)}`).join("\n\n") || "(nessuna skill assegnata)"}\n\n` +
    `ALTRE SKILL DISPONIBILI (puoi indicare quali gli servirebbero):\n${allSkills.filter((s) => !agentSkills.includes(s.name)).map((s) => `- ${s.name}: ${s.description}`).join("\n") || "(nessuna)"}\n\n` +
    (body.note ? `NOTA DEL CEO PER QUESTO TRAINING:\n${body.note}\n\n` : "") +
    (autonomo
      ? `MODALITÀ AUTONOMA: non ci sono feedback del CEO. Studia il ruolo, i fallimenti sopra e le skill, cerca sul web le pratiche migliori per questo ruolo, e riscrivi istruzioni più efficaci.`
      : `Riscrivi le istruzioni complete e aggiornate.`);

  // In autonomia l'agente cerca davvero sul web come si lavora bene nel suo
  // ruolo; col feedback del CEO basta una singola chiamata mirata (meno token).
  const r = autonomo
    ? await callAgentWeb({ apiKey: secrets.api_key, model, system, userMsg, deliver: TOOL, maxTokens: 4000, allowWeb: true })
    : await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: TOOL, maxTokens: 4000 });
  if (!r.ok || !r.input) return fail(r.error ?? "Training fallito", 502, model, r.inTok, r.outTok);
  const p = r.input as { instructions?: string; changelog?: string; feedback_summary?: string };
  const newInstr = String(p.instructions ?? "").trim();
  if (!newInstr) return fail("Istruzioni aggiornate mancanti", 502, model, r.inTok, r.outTok);

  // snapshot della versione corrente PRIMA di sovrascrivere
  await snapshotAgentVersion(supabase, { id: agent.id, version: agent.version, instructions: agent.instructions, created_by: agent.created_by }, `pre-training v${agent.version}`);
  const { error: upErr } = await supabase.from("agent_registry").update({
    instructions: newInstr, version: agent.version + 1,
    feedback_summary: p.feedback_summary ?? agent.feedback_summary ?? null,
    updated_at: new Date().toISOString(),
  }).eq("id", agent.id);
  if (upErr) return fail(upErr.message, 500, model, r.inTok, r.outTok);

  await finishRun(supabase, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: `${agent.display_name} → v${agent.version + 1}\n${p.changelog ?? ""}` });
  await setTaskStatus(supabase, taskId, "done");
  await supabase.from("hermes_events").insert({
    brand: BRAND, kind: "improvement", title: `Agente allenato: ${agent.display_name} (v${agent.version + 1})`,
    body: p.changelog ?? "", ref: { agent_id: agent.id, task_id: taskId, run_id: runId },
  });
  return NextResponse.json({ ok: true, version: agent.version + 1, changelog: p.changelog ?? "" });
}
