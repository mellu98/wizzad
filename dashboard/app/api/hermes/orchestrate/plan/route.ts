import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, type ToolDef } from "@/lib/agents";
import { startRun, finishRun } from "@/lib/hermes-run";
import { AGENT_RUNTIME_CAPABILITIES } from "@/lib/agent-tools";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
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
        description: "Da 1 a 3 task atomici ordinati, ognuno affidabile a UN agente specialista.",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            brief: { type: "string", description: "Cosa deve produrre esattamente questo task." },
            agent_role: { type: "string", description: "Il tipo di specialista che serve, es. 'Copywriter landing', 'Analista angle'." },
            area: { type: "string", description: "agents|finance|marketing|commerce|fulfillment|mission|integrations" },
            model_tier: { type: "string", description: "fast|balanced|reasoning|vision" },
            success_check: { type: "string", description: "Controllo oggettivo e verificabile che determina il successo." },
            failure_condition: { type: "string", description: "Condizione fail-fast che impedisce di simulare l'esecuzione." },
            required_capabilities: { type: "array", items: { type: "string", enum: ["web_search", "web_fetch", "db_tasks_read", "db_tasks_write", "metrics_read", "bibbia_write", "bibbia_propose", "agent_registry_read", "agent_registry_write", "external_api"] }, description: "Capability reali indispensabili; external_api viene rifiutata finché manca un connettore specifico." },
            depends_on_steps: { type: "array", items: { type: "number" }, description: "Numeri 1-based degli step precedenti realmente necessari." },
          },
          required: ["title", "brief", "agent_role", "area", "success_check", "failure_condition", "required_capabilities"],
        },
      },
    },
    required: ["plan_name", "plan_description", "steps"],
  },
};

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { goal?: string; max_steps?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const goal = (body.goal ?? "").trim();
  if (!goal) return NextResponse.json({ ok: false, error: "Descrivi l'obiettivo (goal)" }, { status: 400 });
  const maxSteps = Math.min(3, Math.max(1, body.max_steps ?? 3));

  const supabase = getServerSupabase();
  const normalize = (value: string) => new Set(value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((word) => word.length > 3));
  const similarity = (left: string, right: string) => {
    const a = normalize(left), b = normalize(right);
    if (a.size === 0 || b.size === 0) return 0;
    const common = [...a].filter((word) => b.has(word)).length;
    return common / Math.min(a.size, b.size);
  };
  const existingPlansRes = await supabase.from("hermes_plans").select("id, name, description, status").eq("brand", BRAND).in("status", ["active", "draft"]);
  const duplicate = ((existingPlansRes.data as { id: number; name: string; description: string | null; status: string }[] | null) ?? [])
    .map((plan) => ({ ...plan, score: similarity(goal, `${plan.name} ${plan.description ?? ""}`) }))
    .sort((a, b) => b.score - a.score)[0];
  if (duplicate && duplicate.score >= 0.65) {
    return NextResponse.json({
      ok: true,
      reused: true,
      plan_id: duplicate.id,
      plan_name: duplicate.name,
      message: `Gatekeeper: riuso piano esistente #${duplicate.id}; nuovo piano duplicato bloccato.`,
      score: duplicate.score,
    });
  }
  const [agentsRes, skillsRes, bibbiaRes] = await Promise.all([
    supabase.from("agent_registry").select("id, display_name, role, area, mission, enabled").neq("id", "agent-smith"),
    supabase.from("hermes_skills").select("name, description"),
    supabase.from("bibbia_sections").select("path, section_group, title, content, locked").eq("brand", BRAND).order("path"),
  ]);
  const agents = ((agentsRes.data as { id: string; display_name: string; role: string; area: string; mission: string; enabled: boolean }[]) ?? []);
  const skills = ((skillsRes.data as { name: string; description: string }[]) ?? []);
  const bibbia = ((bibbiaRes.data as { path: string; section_group: string; title: string; content: string | null; locked: boolean }[]) ?? []);

  const runId = await startRun(supabase, { brand: BRAND, task_id: null, kind: "orchestrate-plan", route: ROUTE, model: "", input_summary: goal });
  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) { await finishRun(supabase, runId, { status: "error", error: "API key mancante" }); return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 }); }
  const model = modelForTier("reasoning", config.model || "");

  const agentsCtx = agents.length ? agents.map((a) => `- ${a.display_name} (${a.role}, area ${a.area}, ${a.enabled ? "attivo" : "spento"}): ${a.mission}`).join("\n") : "(nessun agente)";
  const skillsCtx = skills.length ? skills.map((s) => `- ${s.name}: ${s.description}`).join("\n") : "(nessuna)";
  // Il planner deve vedere ANCHE le sezioni vuote con il path esatto: senza
  // questo non può pianificare di riempirle (era la causa della Bibbia ferma).
  const filledCtx = bibbia.filter((b) => (b.content ?? "").trim().length > 30)
    .map((b) => `- ${b.path} (${b.title}) — già compilata`).join("\n") || "(nessuna)";
  const emptyCtx = bibbia.filter((b) => (b.content ?? "").trim().length <= 30)
    .map((b) => `- ${b.path} (${b.title})${b.locked ? " [LOCK: serve proposta]" : ""} — VUOTA`).join("\n") || "(nessuna)";

  const system =
    "Sei Hermes, orchestratore di un e-commerce DTC (ONYX). Scomponi l'obiettivo del CEO in un piano di pochi task concreti, ognuno affidabile a UN agente specialista. " +
    "Preferisci ruoli coerenti con gli agenti già esistenti; introduci un ruolo nuovo solo se serve davvero. Ordina i task per dipendenza. In italiano.\n\n" +
    "REGOLE DI DELEGA (obbligatorie):\n" +
    "1. Ogni task deve avere una DESTINAZIONE concreta: dove finisce il risultato. Se il risultato è conoscenza di brand, la destinazione è un path ESATTO di sezione Bibbia scelto dall'elenco fornito. Scrivi il path nel brief.\n" +
    "2. Nel brief indica lo STRUMENTO da usare: `scrivi_bibbia` per le sezioni non-lock, `deposita_proposta_bibbia` per quelle marcate LOCK. Il task non è finito finché il tool non ha restituito ok/verified.\n" +
    "3. Un task che produce solo testo senza scriverlo da nessuna parte è VIETATO: riformulalo con la destinazione.\n" +
    "4. Non creare task che dipendono da risorse esterne non verificate (una landing, un URL, un account) se non sei certo che esistano: preferisci task che l'agente può completare con ciò che ha (Bibbia, metriche, ricerca web).\n" +
    "5. Priorità alle sezioni VUOTE della Bibbia quando l'obiettivo riguarda il brand: sono il buco reale da chiudere.";

  const userMsg =
    `AGENTI ESISTENTI:\n${agentsCtx}\n\nSKILL:\n${skillsCtx}\n\n` +
    `SEZIONI BIBBIA GIÀ COMPILATE:\n${filledCtx}\n\n` +
    `SEZIONI BIBBIA DA RIEMPIRE (usa questi path esatti come destinazione):\n${emptyCtx}\n\n` +
    `OBIETTIVO DEL CEO:\n${goal}\n\nProduci il piano (max ${maxSteps} step). Ogni brief deve dire: cosa produrre, in quale path scrivere e con quale strumento.`;

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: TOOL, maxTokens: 2500 });
  if (!r.ok || !r.input) { await finishRun(supabase, runId, { status: "error", model, input_tokens: r.inTok || null, output_tokens: r.outTok || null, error: r.error ?? "Pianificazione fallita" }); return NextResponse.json({ ok: false, error: r.error ?? "Pianificazione fallita" }, { status: 502 }); }
  const p = r.input as { plan_name?: string; plan_description?: string; steps?: { title: string; brief: string; agent_role: string; area: string; model_tier?: string; success_check: string; failure_condition: string; required_capabilities: string[]; depends_on_steps?: number[] }[] };
  const steps = (p.steps ?? []).slice(0, maxSteps);
  if (steps.length === 0) { await finishRun(supabase, runId, { status: "error", model, error: "Nessuno step prodotto" }); return NextResponse.json({ ok: false, error: "Nessuno step prodotto" }, { status: 502 }); }

  // Capability gate PRIMA della creazione del piano: i tool runtime sono reali
  // e condivisi da Hermes e da ogni agente. Capability non collegate (es.
  // external_api generica) fermano il piano senza creare task fantasma.
  const runtimeCapabilities = new Set<string>(AGENT_RUNTIME_CAPABILITIES);
  const unsupported = steps.flatMap((step, index) =>
    (step.required_capabilities ?? [])
      .filter((capability) => !runtimeCapabilities.has(capability))
      .map((capability) => ({ step: index + 1, capability }))
  );
  if (unsupported.length > 0) {
    const error = `FALLITO — capability gate pre-piano: ${unsupported.map((item) => `step ${item.step}: ${item.capability}`).join(", ")}`;
    await finishRun(supabase, runId, { status: "error", model, input_tokens: r.inTok, output_tokens: r.outTok, error });
    return NextResponse.json({ ok: false, error, unsupported }, { status: 422 });
  }

  // crea il piano
  const planRes = await supabase.from("hermes_plans").insert({ brand: BRAND, name: (p.plan_name ?? goal.slice(0, 60)), description: p.plan_description ?? goal.slice(0, 200), status: "active" }).select("id").single();
  const planId = (planRes.data as { id: number } | null)?.id ?? null;

  // Crea task atomici con gate esplicito e dipendenze visibili.
  const areaRes = await supabase.rpc("get_valid_agent_areas");
  const validAreas = Array.isArray(areaRes.data) ? areaRes.data.map(String) : [];
  const created: { id: number; title: string }[] = [];
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    const dependencies = (step.depends_on_steps ?? [])
      .filter((number) => Number.isInteger(number) && number > 0 && number <= index)
      .map((number) => created[number - 1]?.id)
      .filter((id): id is number => typeof id === "number");
    const area = validAreas.includes(step.area) ? step.area : "planning";
    const insert = await supabase.from("hermes_tasks").insert({
      brand: BRAND,
      plan_id: planId,
      title: step.title,
      brief: `${step.brief}\n\nSUCCESS: ${step.success_check}\nFAIL-FAST: ${step.failure_condition}\nCAPABILITY: ${step.required_capabilities.join(", ") || "nessuna"}\n\n[ruolo suggerito: ${step.agent_role} · area ${area}${step.model_tier ? ` · ${step.model_tier}` : ""}]`,
      agent: null,
      area,
      depends_on: dependencies,
      metadata: {
        agent_role: step.agent_role,
        model_tier: step.model_tier ?? "balanced",
        success_check: step.success_check,
        failure_condition: step.failure_condition,
        required_capabilities: step.required_capabilities,
        capability_gate: "pending",
      },
      status: "todo",
      priority: index + 1,
    }).select("id, title").single();
    if (insert.error) {
      await finishRun(supabase, runId, { status: "error", model, error: insert.error.message });
      return NextResponse.json({ ok: false, error: insert.error.message }, { status: 500 });
    }
    created.push(insert.data as { id: number; title: string });
  }

  await finishRun(supabase, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: `Piano "${p.plan_name}" · ${created.length} task creati.` });
  await supabase.from("hermes_events").insert({ brand: BRAND, kind: "plan", title: `Piano creato: ${p.plan_name}`, body: `${created.length} task da eseguire.`, ref: { plan_id: planId, run_id: runId } });

  return NextResponse.json({ ok: true, plan_id: planId, plan_name: p.plan_name, plan_description: p.plan_description, tasks: created });
}
