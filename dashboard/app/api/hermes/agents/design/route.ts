import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, slugAgentId, snapshotAgentVersion, type ToolDef } from "@/lib/agents";
import { createTask, startRun, finishRun, setTaskStatus } from "@/lib/hermes-run";

export const dynamic = "force-dynamic";
export const maxDuration = 90;
const BRAND = "onyx";
const ROUTE = "/api/hermes/agents/design";

const TOOL: ToolDef = {
  name: "progetta_agente",
  description: "Progetta un nuovo agente specialista, oppure indica di riusarne uno esistente.",
  input_schema: {
    type: "object",
    properties: {
      reuse_existing_id: { type: "string", description: "Se un agente esistente copre già il bisogno, il suo id. Altrimenti stringa vuota." },
      id: { type: "string", description: "id slug del nuovo agente (minuscolo-con-trattini), se non si riusa." },
      display_name: { type: "string" },
      role: { type: "string", description: "Ruolo breve, es. 'Copywriter landing'." },
      area: { type: "string", description: "Area: agents|finance|marketing|commerce|fulfillment|mission|integrations." },
      mission: { type: "string", description: "Una frase: a cosa serve questo agente." },
      instructions: { type: "string", description: "Il manuale operativo dell'agente (il suo system prompt): come lavora, cosa produce, vincoli." },
      model_tier: { type: "string", description: "fast|balanced|reasoning|vision" },
      approval_policy: { type: "string", description: "observe|recommend|approve|auto_safe, proporzionata al rischio." },
      max_cost_eur: { type: "number", description: "Budget massimo per esecuzione in €." },
      capabilities: { type: "array", items: { type: "string" }, description: "Elenco capacità operative." },
      skills: { type: "array", items: { type: "string" }, description: "Nomi di skill (SOP) su cui si appoggia." },
    },
    required: ["reuse_existing_id", "id", "display_name", "role", "area", "mission", "instructions", "model_tier", "approval_policy", "max_cost_eur"],
  },
};

export async function POST(req: Request) {
  let body: { need?: string; area?: string; name?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const need = (body.need ?? "").trim();
  if (!need) return NextResponse.json({ ok: false, error: "Descrivi il bisogno (need)" }, { status: 400 });

  const supabase = getServerSupabase();
  const smithRes = await supabase.from("agent_registry").select("instructions, model_tier").eq("id", "agent-smith").single();
  const agentsRes = await supabase.from("agent_registry").select("id, display_name, role, area, mission, enabled");
  const skillsRes = await supabase.from("hermes_skills").select("name, description");
  const existing = (agentsRes.data as { id: string; display_name: string; role: string; area: string; mission: string; enabled: boolean }[]) ?? [];

  const taskId = await createTask(supabase, {
    brand: BRAND, title: `Progetta agente: ${need.slice(0, 60)}`,
    brief: "L'Officina Agenti valuta se riusare un agente o crearne uno nuovo.", agent: "agent-smith", status: "in_progress",
  });
  const runId = await startRun(supabase, { brand: BRAND, task_id: taskId, kind: "agent-design", route: ROUTE, model: "", input_summary: need });
  const fail = async (msg: string, code: number, model = "", inTok = 0, outTok = 0) => {
    await finishRun(supabase, runId, { status: "error", model, input_tokens: inTok || null, output_tokens: outTok || null, error: msg });
    await setTaskStatus(supabase, taskId, "blocked");
    return NextResponse.json({ ok: false, error: msg }, { status: code });
  };

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return fail("Configura la Anthropic API key in Integrazioni → Claude AI", 400);
  const model = modelForTier((smithRes.data as { model_tier?: string } | null)?.model_tier, config.model || "");

  const rosterCtx = existing.map((a) => `- ${a.id} · ${a.display_name} (${a.role}, area ${a.area}, ${a.enabled ? "attivo" : "spento"}): ${a.mission}`).join("\n");
  const skillsCtx = ((skillsRes.data as { name: string; description: string }[]) ?? []).map((s) => `- ${s.name}: ${s.description}`).join("\n");
  const userMsg =
    `ROSTER ATTUALE (non moltiplicare gli agenti — riusa se copre già il bisogno):\n${rosterCtx || "(vuoto)"}\n\n` +
    `SKILL DISPONIBILI:\n${skillsCtx || "(nessuna)"}\n\n` +
    `BISOGNO DEL CEO:\n${need}${body.area ? `\n\nArea suggerita: ${body.area}` : ""}${body.name ? `\n\nNome suggerito: ${body.name}` : ""}\n\n` +
    `Se un agente esistente copre il bisogno, imposta reuse_existing_id. Altrimenti progetta un nuovo agente specialista, snello e allenabile.`;

  const r = await callTool({ apiKey: secrets.api_key, model, system: (smithRes.data as { instructions?: string } | null)?.instructions ?? "", userMsg, tool: TOOL, maxTokens: 3000 });
  if (!r.ok || !r.input) return fail(r.error ?? "Progettazione fallita", 502, model, r.inTok, r.outTok);
  const p = r.input as Record<string, unknown>;

  // Riuso di un agente esistente: nessuna creazione.
  const reuse = String(p.reuse_existing_id ?? "").trim();
  if (reuse && existing.some((a) => a.id === reuse)) {
    await finishRun(supabase, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: `Riuso agente esistente: ${reuse}` });
    await setTaskStatus(supabase, taskId, "done");
    await supabase.from("hermes_events").insert({ brand: BRAND, kind: "info", title: `Nessun nuovo agente: riuso ${reuse}`, body: `Per "${need.slice(0, 80)}" l'Officina ha scelto di riusare l'agente ${reuse}.` });
    return NextResponse.json({ ok: true, reused: reuse });
  }

  // Nuovo agente: id univoco.
  let id = slugAgentId(String(p.id ?? body.name ?? p.display_name ?? "agente"));
  const taken = new Set(existing.map((a) => a.id));
  if (taken.has(id)) { let i = 2; while (taken.has(`${id}-${i}`)) i++; id = `${id}-${i}`; }
  const tiers = ["fast", "balanced", "reasoning", "vision"];
  const policies = ["observe", "recommend", "approve", "auto_safe"];
  const tier = tiers.includes(String(p.model_tier)) ? String(p.model_tier) : "balanced";
  const policy = policies.includes(String(p.approval_policy)) ? String(p.approval_policy) : "approve";
  const instructions = String(p.instructions ?? "").trim();
  if (!instructions) return fail("Istruzioni agente mancanti", 502, model, r.inTok, r.outTok);

  const { error: insErr } = await supabase.from("agent_registry").insert({
    id, display_name: String(p.display_name ?? id), role: String(p.role ?? "Specialista"),
    area: String(p.area ?? body.area ?? "agents"), mission: String(p.mission ?? need.slice(0, 140)),
    source: "hermes", status: "configured", enabled: false, autonomy: 1, approval_policy: policy,
    trigger_type: "manual", cadence: "on demand", model_tier: tier, max_cost_eur: Number(p.max_cost_eur ?? 0.15) || 0.15,
    capabilities: Array.isArray(p.capabilities) ? p.capabilities : [], skills: Array.isArray(p.skills) ? p.skills : [],
    writes_to: [], priority: 100, created_by: "agent-smith", version: 1, instructions,
  });
  if (insErr) return fail(insErr.message, 500, model, r.inTok, r.outTok);

  await snapshotAgentVersion(supabase, { id, version: 1, instructions, created_by: "agent-smith" }, "creazione");
  await finishRun(supabase, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: `Nuovo agente ${id} (${p.display_name}) — parte spento, attivalo tu.\n${instructions.slice(0, 800)}` });
  await setTaskStatus(supabase, taskId, "review");
  await supabase.from("hermes_events").insert({
    brand: BRAND, kind: "improvement", title: `Nuovo agente progettato: ${p.display_name}`,
    body: `${p.role} · area ${p.area}. Parte spento, in attesa che tu lo attivi.`, ref: { agent_id: id, task_id: taskId, run_id: runId },
  });
  return NextResponse.json({ ok: true, agent_id: id });
}
