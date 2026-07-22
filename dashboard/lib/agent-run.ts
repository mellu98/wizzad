import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callAgentWeb, modelForTier, type ToolDef, type AgentRow } from "@/lib/agents";
import { AGENT_TOOLS, makeToolExecutor } from "@/lib/agent-tools";
import { extractUrls, fetchReadable } from "@/lib/fetch-content";
import { startRun, finishRun, setTaskStatus } from "@/lib/hermes-run";

type SB = ReturnType<typeof getServerSupabase>;
const BRAND = "onyx";

const DELIVER: ToolDef = {
  name: "consegna_lavoro",
  description: "Consegna il risultato del task: cosa hai prodotto e come.",
  input_schema: {
    type: "object",
    properties: {
      summary: { type: "string", description: "1-2 frasi: cosa hai fatto." },
      deliverable: { type: "string", description: "L'output vero e completo del task (testo/markdown pronto all'uso)." },
      how: { type: "string", description: "Metodo/passi seguiti, in breve." },
      needs_human: { type: "boolean", description: "true se serve revisione/approvazione umana prima di usarlo." },
      open_questions: { type: "array", items: { type: "string" }, description: "Dubbi o dati mancanti, se ce ne sono." },
    },
    required: ["summary", "deliverable", "how", "needs_human"],
  },
};

export type RunResult = { ok: boolean; error?: string; taskId: number; agentId?: string; status?: string; deliverable?: string };

// Esegue l'agente ASSEGNATO al task: usa le sue istruzioni come system prompt,
// gli passa le skill (SOP) su cui si appoggia + il contesto, e ne salva
// l'output sul task. È il "runner generico": qualsiasi agente può girare qui.
export async function runAgentOnTask(sb: SB, taskId: number): Promise<RunResult> {
  const tRes = await sb.from("hermes_tasks").select("id, title, brief, agent, plan_id, status").eq("id", taskId).single();
  if (tRes.error) return { ok: false, error: tRes.error.message, taskId };
  const task = tRes.data as { id: number; title: string; brief: string | null; agent: string | null; plan_id: number | null; status: string };
  if (!task.agent) return { ok: false, error: "Task senza agente assegnato", taskId };

  const aRes = await sb.from("agent_registry").select("*").eq("id", task.agent).single();
  if (aRes.error) return { ok: false, error: `Agente ${task.agent} non trovato`, taskId, agentId: task.agent };
  const agent = aRes.data as AgentRow;
  if (!agent.enabled) return { ok: false, error: `Agente ${agent.display_name} è spento`, taskId, agentId: agent.id };

  const skillNames = Array.isArray(agent.skills) ? (agent.skills as string[]) : [];
  const [skillsRes, planRes, cfgRes, secRes] = await Promise.all([
    skillNames.length ? sb.from("hermes_skills").select("name, body").in("name", skillNames) : Promise.resolve({ data: [] as { name: string; body: string }[] }),
    task.plan_id ? sb.from("hermes_plans").select("name, description").eq("id", task.plan_id).maybeSingle() : Promise.resolve({ data: null }),
    sb.from("hermes_config").select("autonomy").eq("brand", BRAND).maybeSingle(),
    sb.from("bibbia_sections").select("path, locked, content").eq("brand", BRAND).order("path"),
  ]);
  const skills = (skillsRes.data as { name: string; body: string }[]) ?? [];
  const sections = (secRes.data as { path: string; locked: boolean; content: string | null }[]) ?? [];
  const sectionsCtx = sections.map((s) => `- ${s.path}${s.locked ? " [LOCK]" : ""}: ${(s.content ?? "").trim() ? "compilata" : "VUOTA"}`).join("\n");
  const plan = planRes.data as { name: string; description: string | null } | null;
  const autonomy = (cfgRes.data as { autonomy: string } | null)?.autonomy ?? "testing";

  await setTaskStatus(sb, taskId, "in_progress");
  const runId = await startRun(sb, { brand: BRAND, task_id: taskId, kind: "agent-run", route: "/api/hermes/agents/run", model: "", input_summary: `${agent.display_name} → ${task.title}` });

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) {
    await finishRun(sb, runId, { status: "error", error: "API key mancante" });
    await setTaskStatus(sb, taskId, "blocked");
    return { ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI", taskId, agentId: agent.id };
  }
  const model = modelForTier(agent.model_tier, config.model || "");

  // Accesso a internet: pre-scarica gli URL espliciti citati nel task (es. la
  // landing da leggere), così l'agente ha subito il testo anche senza cercare.
  let webCtx = "";
  const urls = [...new Set(extractUrls(`${task.title}\n${task.brief ?? ""}`))].slice(0, 2);
  for (const u of urls) {
    const got = await fetchReadable(u);
    if (got?.text) webCtx += `\n\n[CONTENUTO da ${got.url} (${got.source})]\n${got.text.slice(0, 12000)}`;
  }

  const skillsCtx = skills.length ? skills.map((s) => `### SKILL: ${s.name}\n${s.body}`).join("\n\n") : "(nessuna skill collegata)";
  const system =
    agent.instructions +
    "\n\nHai accesso a internet (web_search per cercare, web_fetch per leggere pagine): usalo quando servono dati esterni, competitor, trend o il testo di una pagina. " +
    "Hai STRUMENTI-AZIONE con accesso reale e COMPLETO al DB: leggi_metriche (P&L/COD dal vivo), scrivi_bibbia (SCRIVE in QUALSIASI sezione, anche lock, coi path esatti qui sotto) e gestisci_task (cambia stato/archivia i task). Accesso totale concesso dal CEO in ambiente test: NON dire mai 'non posso accedere al DB', puoi. " +
    "Se il task chiede di compilare/aggiornare la Bibbia NON limitarti a produrre testo: USA scrivi_bibbia per applicarlo davvero, poi consegna un riepilogo. " +
    "Vincoli: lavori SOLO sul task assegnato; se un dato manca lo cerchi (web) o lo segnali invece di inventarlo. Consegna con consegna_lavoro.";
  const userMsg =
    (plan ? `PIANO: ${plan.name}${plan.description ? ` — ${plan.description}` : ""}\n\n` : "") +
    `SEZIONI BIBBIA (path esatti — scrivi in quelle VUOTE non-lock):\n${sectionsCtx}\n\n` +
    `SKILL A DISPOSIZIONE:\n${skillsCtx}\n\n` +
    `TASK DA ESEGUIRE:\nTitolo: ${task.title}\nBrief: ${task.brief || "(nessuno)"}` +
    (webCtx ? `\n\nCONTENUTO WEB GIÀ SCARICATO:${webCtx}` : "") +
    `\n\nProduci il deliverable completo.`;

  const execTool = makeToolExecutor(sb, { brand: BRAND, taskId, agentId: agent.id });
  const r = await callAgentWeb({ apiKey: secrets.api_key, model, system, userMsg, deliver: DELIVER, maxTokens: 4500, allowWeb: true, customTools: AGENT_TOOLS, execTool });
  if (!r.ok || (!r.input && !r.text)) {
    await finishRun(sb, runId, { status: "error", model, input_tokens: r.inTok || null, output_tokens: r.outTok || null, error: r.error ?? "Esecuzione fallita" });
    await setTaskStatus(sb, taskId, "blocked");
    // SIA · Improvement Agent: impara dal fallimento (guardato a 30 min/agente)
    try {
      const { improveAgentFromRun } = await import("@/lib/agent-orchestrate");
      await improveAgentFromRun(sb, agent.id, `${r.error ?? "fallimento"} — task: ${task.title}`);
    } catch { /* non bloccante */ }
    return { ok: false, error: r.error ?? "Esecuzione fallita", taskId, agentId: agent.id };
  }
  const p = (r.input ?? { deliverable: r.text, summary: "Consegna dell'agente.", how: "", needs_human: false }) as { summary?: string; deliverable?: string; how?: string; needs_human?: boolean; open_questions?: string[] };
  const deliverable = String(p.deliverable ?? r.text ?? "").trim();
  const q = Array.isArray(p.open_questions) ? p.open_questions.filter(Boolean) : [];

  // Autonomia:
  // - testing  -> il task si chiude da solo (done). Il CEO allinea DOPO col
  //               feedback; eventuali dubbi restano annotati, non bloccano.
  // - guarded  -> auto_safe+nessun dubbio => done, altrimenti review.
  const autoDone = autonomy === "testing" ? true : (agent.approval_policy === "auto_safe" && p.needs_human !== true);
  const finalStatus = autoDone ? "done" : "review";
  await sb.from("hermes_tasks").update({
    output: deliverable, how: String(p.how ?? "").slice(0, 4000),
    status: finalStatus, updated_at: new Date().toISOString(), ...(autoDone ? { done_at: new Date().toISOString() } : {}),
  }).eq("id", taskId);

  const actions = r.toolsUsed && r.toolsUsed.length ? ` · azioni: ${r.toolsUsed.join(", ")}` : "";
  await finishRun(sb, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok,
    output_summary: `${r.usedWeb ? "🌐 " : ""}${p.summary ?? ""}${actions}${q.length ? `\nDubbi: ${q.join("; ")}` : ""}\n\n${deliverable.slice(0, 1200)}` });
  await sb.from("hermes_events").insert({
    brand: BRAND, kind: autoDone ? "task_done" : "info",
    title: `${agent.display_name}: ${task.title.slice(0, 60)}`,
    body: `${p.summary ?? ""}${actions}${q.length ? ` · dubbi: ${q.join("; ")}` : ""}`, ref: { task_id: taskId, agent_id: agent.id, run_id: runId },
  });
  return { ok: true, taskId, agentId: agent.id, status: finalStatus, deliverable };
}
