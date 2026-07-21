import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, type ToolDef } from "@/lib/agents";
import { startRun, finishRun } from "@/lib/hermes-run";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const BRAND = "onyx";
const ROUTE = "/api/hermes/orchestrate/plan";

const TOOL: ToolDef = {
  name: "scomponi_obiettivo",
  description: "Scompone l'obiettivo del CEO in un piano eseguibile di task specialistici.",
  input_schema: {
    type: "object",
    properties: {
      plan_name: { type: "string", description: "Nome breve del piano." },
      plan_description: { type: "string", description: "Una frase: l'obiettivo e il criterio di 'fatto'." },
      steps: {
        type: "array",
        description: "Da 2 a 6 task ordinati, ognuno affidabile a UN agente specialista.",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            brief: { type: "string", description: "Cosa deve produrre esattamente questo task." },
            agent_role: { type: "string", description: "Il tipo di specialista che serve, es. 'Copywriter landing', 'Analista angle'." },
            area: { type: "string", description: "agents|finance|marketing|commerce|fulfillment|mission|integrations" },
            model_tier: { type: "string", description: "fast|balanced|reasoning|vision" },
          },
          required: ["title", "brief", "agent_role", "area"],
        },
      },
    },
    required: ["plan_name", "plan_description", "steps"],
  },
};

export async function POST(req: Request) {
  let body: { goal?: string; max_steps?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const goal = (body.goal ?? "").trim();
  if (!goal) return NextResponse.json({ ok: false, error: "Descrivi l'obiettivo (goal)" }, { status: 400 });
  const maxSteps = Math.min(8, Math.max(1, body.max_steps ?? 6));

  const supabase = getServerSupabase();
  const [agentsRes, skillsRes, bibbiaRes] = await Promise.all([
    supabase.from("agent_registry").select("id, display_name, role, area, mission, enabled").neq("id", "agent-smith"),
    supabase.from("hermes_skills").select("name, description"),
    supabase.from("bibbia_sections").select("section_group, title, content").eq("brand", BRAND),
  ]);
  const agents = ((agentsRes.data as { id: string; display_name: string; role: string; area: string; mission: string; enabled: boolean }[]) ?? []);
  const skills = ((skillsRes.data as { name: string; description: string }[]) ?? []);
  const bibbia = ((bibbiaRes.data as { section_group: string; title: string; content: string }[]) ?? []);

  const runId = await startRun(supabase, { brand: BRAND, task_id: null, kind: "orchestrate-plan", route: ROUTE, model: "", input_summary: goal });
  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) { await finishRun(supabase, runId, { status: "error", error: "API key mancante" }); return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 }); }
  const model = modelForTier("reasoning", config.model || "");

  const agentsCtx = agents.length ? agents.map((a) => `- ${a.display_name} (${a.role}, area ${a.area}, ${a.enabled ? "attivo" : "spento"}): ${a.mission}`).join("\n") : "(nessun agente)";
  const skillsCtx = skills.length ? skills.map((s) => `- ${s.name}: ${s.description}`).join("\n") : "(nessuna)";
  const bibbiaCtx = bibbia.filter((b) => b.content.trim()).map((b) => `${b.section_group}/${b.title}`).join(", ") || "(Bibbia vuota)";
  const system =
    "Sei Hermes, orchestratore di un e-commerce DTC (ONYX). Scomponi l'obiettivo del CEO in un piano di pochi task concreti, ognuno affidabile a UN agente specialista. " +
    "Preferisci ruoli coerenti con gli agenti già esistenti; introduci un ruolo nuovo solo se serve davvero. Ordina i task per dipendenza. In italiano.";
  const userMsg =
    `AGENTI ESISTENTI:\n${agentsCtx}\n\nSKILL:\n${skillsCtx}\n\nSEZIONI BIBBIA COMPILATE:\n${bibbiaCtx}\n\n` +
    `OBIETTIVO DEL CEO:\n${goal}\n\nProduci il piano (max ${maxSteps} step).`;

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: TOOL, maxTokens: 2500 });
  if (!r.ok || !r.input) { await finishRun(supabase, runId, { status: "error", model, input_tokens: r.inTok || null, output_tokens: r.outTok || null, error: r.error ?? "Pianificazione fallita" }); return NextResponse.json({ ok: false, error: r.error ?? "Pianificazione fallita" }, { status: 502 }); }
  const p = r.input as { plan_name?: string; plan_description?: string; steps?: { title: string; brief: string; agent_role: string; area: string; model_tier?: string }[] };
  const steps = (p.steps ?? []).slice(0, maxSteps);
  if (steps.length === 0) { await finishRun(supabase, runId, { status: "error", model, error: "Nessuno step prodotto" }); return NextResponse.json({ ok: false, error: "Nessuno step prodotto" }, { status: 502 }); }

  // crea il piano
  const planRes = await supabase.from("hermes_plans").insert({ brand: BRAND, name: (p.plan_name ?? goal.slice(0, 60)), description: p.plan_description ?? goal.slice(0, 200), status: "active" }).select("id").single();
  const planId = (planRes.data as { id: number } | null)?.id ?? null;

  // crea i task (todo). L'agente viene assegnato/creato in fase di step.
  const rows = steps.map((s, i) => ({
    brand: BRAND, plan_id: planId, title: s.title,
    brief: `${s.brief}\n\n[ruolo suggerito: ${s.agent_role} · area ${s.area}${s.model_tier ? ` · ${s.model_tier}` : ""}]`,
    agent: null as string | null, status: "todo", priority: i + 1,
  }));
  const insRes = await supabase.from("hermes_tasks").insert(rows).select("id, title");
  const created = (insRes.data as { id: number; title: string }[]) ?? [];

  await finishRun(supabase, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: `Piano "${p.plan_name}" · ${created.length} task creati.` });
  await supabase.from("hermes_events").insert({ brand: BRAND, kind: "plan", title: `Piano creato: ${p.plan_name}`, body: `${created.length} task da eseguire.`, ref: { plan_id: planId, run_id: runId } });

  return NextResponse.json({ ok: true, plan_id: planId, plan_name: p.plan_name, plan_description: p.plan_description, tasks: created });
}
