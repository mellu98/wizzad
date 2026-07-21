import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, snapshotAgentVersion, type ToolDef, type AgentRow } from "@/lib/agents";
import { createTask, startRun, finishRun, setTaskStatus } from "@/lib/hermes-run";

export const dynamic = "force-dynamic";
export const maxDuration = 90;
const BRAND = "onyx";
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
  let body: { agent_id?: string; note?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.agent_id) return NextResponse.json({ ok: false, error: "agent_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const aRes = await supabase.from("agent_registry").select("*").eq("id", body.agent_id).single();
  if (aRes.error) return NextResponse.json({ ok: false, error: aRes.error.message }, { status: 404 });
  const agent = aRes.data as AgentRow;

  // Raccogli i feedback: task con rating/nota assegnati a questo agente + insight.
  const [tasksRes, insRes] = await Promise.all([
    supabase.from("hermes_tasks").select("title, status, feedback_rating, feedback_note, output").eq("agent", body.agent_id).not("feedback_rating", "is", null).order("updated_at", { ascending: false }).limit(20),
    supabase.from("agent_insights").select("severity, title, body, suggestion").eq("agent", body.agent_id).order("created_at", { ascending: false }).limit(10),
  ]);
  const fbTasks = (tasksRes.data as { title: string; status: string; feedback_rating: string | null; feedback_note: string | null; output: string | null }[]) ?? [];
  const insights = (insRes.data as { severity: string; title: string; body: string | null; suggestion: string | null }[]) ?? [];

  const taskId = await createTask(supabase, { brand: BRAND, title: `Allena agente: ${agent.display_name}`, brief: "Migliora le istruzioni dell'agente dai feedback.", agent: "agent-smith", status: "in_progress" });
  const runId = await startRun(supabase, { brand: BRAND, task_id: taskId, kind: "agent-train", route: ROUTE, model: "", input_summary: `Training ${agent.id}: ${fbTasks.length} feedback, ${insights.length} insight` });
  const fail = async (msg: string, code: number, model = "", inTok = 0, outTok = 0) => {
    await finishRun(supabase, runId, { status: "error", model, input_tokens: inTok || null, output_tokens: outTok || null, error: msg });
    await setTaskStatus(supabase, taskId, "blocked");
    return NextResponse.json({ ok: false, error: msg }, { status: code });
  };

  if (fbTasks.length === 0 && insights.length === 0 && !body.note) {
    return fail("Nessun feedback disponibile per questo agente: dai un rating/nota a un suo task, oppure aggiungi una nota di training.", 400);
  }

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return fail("Configura la Anthropic API key in Integrazioni → Claude AI", 400);
  const model = modelForTier("reasoning", config.model || "");

  const fbCtx = fbTasks.map((t) => `- [${t.feedback_rating}] ${t.title}${t.feedback_note ? ` — nota: ${t.feedback_note}` : ""}`).join("\n") || "(nessun task con rating)";
  const insCtx = insights.map((i) => `- (${i.severity}) ${i.title}: ${i.body ?? ""}${i.suggestion ? ` → ${i.suggestion}` : ""}`).join("\n") || "(nessun insight)";
  const system = "Sei l'Officina Agenti: alleni un agente specialista migliorando le sue istruzioni sui feedback, senza smontare ciò che già funziona. Mantieni il formato e lo scopo; correggi i problemi concreti. In italiano.";
  const userMsg =
    `AGENTE: ${agent.display_name} (${agent.role}, area ${agent.area})\n\n` +
    `ISTRUZIONI ATTUALI (v${agent.version}):\n${agent.instructions}\n\n` +
    (agent.feedback_summary ? `MEMORIA DI TRAINING:\n${agent.feedback_summary}\n\n` : "") +
    `FEEDBACK SUI TASK:\n${fbCtx}\n\nINSIGHT:\n${insCtx}\n\n` +
    (body.note ? `NOTA DEL CEO PER QUESTO TRAINING:\n${body.note}\n\n` : "") +
    `Riscrivi le istruzioni complete e aggiornate.`;

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: TOOL, maxTokens: 4000 });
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
