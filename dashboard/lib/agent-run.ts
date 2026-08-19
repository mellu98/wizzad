import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callAgentWeb, modelForTier, type ToolDef, type AgentRow } from "@/lib/agents";
import { AGENT_RUNTIME_CAPABILITIES, AGENT_TOOLS, makeToolExecutor } from "@/lib/agent-tools";
import { extractUrls, fetchReadable } from "@/lib/fetch-content";
import { startRun, finishRun, setTaskStatus } from "@/lib/hermes-run";
import { brandAttivo } from "@/lib/brand";

type SB = ReturnType<typeof getServerSupabase>;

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
  const BRAND = await brandAttivo();
  const tRes = await sb.from("hermes_tasks").select("id, title, brief, agent, plan_id, status, metadata, depends_on").eq("id", taskId).single();
  if (tRes.error) return { ok: false, error: tRes.error.message, taskId };
  const task = tRes.data as { id: number; title: string; brief: string | null; agent: string | null; plan_id: number | null; status: string; metadata: Record<string, unknown> | null; depends_on: number[] | null };

  // Un task padre non si esegue: aspetta i propri sottotask.
  if (task.metadata?.decomposed === true) {
    return { ok: false, error: "Task spezzato in sottotask: eseguili singolarmente.", taskId, status: "blocked" };
  }

  // Difesa dal timeout: un obiettivo troppo largo viene STRUTTURATO invece di
  // essere tentato in una chiamata sola che finirebbe fuori tempo massimo.
  // I sottotask sono lavori stretti, ognuno in una chiamata breve.
  const isSubtask = typeof task.metadata?.subtask_of === "number";
  if (!isSubtask) {
    const { needsSplit } = await import("@/lib/agent-decompose-guard");
    if (needsSplit(task.title, task.brief)) {
      const { decomposeTask } = await import("@/lib/agent-decompose");
      const areaRes = await sb.from("hermes_tasks").select("area").eq("id", taskId).maybeSingle();
      const split = await decomposeTask(sb, {
        id: task.id, title: task.title, brief: task.brief,
        area: (areaRes.data as { area: string | null } | null)?.area ?? null,
        plan_id: task.plan_id,
      });
      if (split.ok && split.needed) {
        return {
          ok: true, taskId, status: "blocked",
          deliverable: `Spezzato in ${split.created.length} sottotask: ${split.created.map((c) => `#${c.id} ${c.title}`).join(" · ")}`,
        };
      }
    }
  }

  // Sequenza reale: uno step non parte finche' i suoi predecessori non sono
  // completati. E' cio' che rende "step 1 lavora, step 2 aspetta" un fatto e
  // non una promessa nel brief.
  let siblingCtx = "";
  const deps = Array.isArray(task.depends_on) ? task.depends_on : [];
  if (deps.length > 0) {
    const depRes = await sb.from("hermes_tasks").select("id, title, status, output").eq("brand", BRAND).in("id", deps);
    const depRows = (depRes.data as { id: number; title: string; status: string; output: string | null }[] | null) ?? [];
    const pending = depRows.filter((d) => d.status !== "done");
    if (pending.length > 0) {
      return {
        ok: false, taskId, status: "blocked",
        error: `In attesa dello step precedente: ${pending.map((d) => `#${d.id} ${d.title}`).join(", ")}`,
      };
    }
    // I predecessori sono pronti: il loro lavoro diventa il contesto di questo.
    const withOutput = depRows.filter((d) => (d.output ?? "").trim());
    if (withOutput.length > 0) {
      siblingCtx = "\n\nRISULTATI DEGLI STEP PRECEDENTI (usali, non rifare il loro lavoro):\n" +
        withOutput.map((d) => `### #${d.id} — ${d.title}\n${(d.output ?? "").slice(0, 6000)}`).join("\n\n");
    }
  }

  // Assegnazione auto-risolvente: un task senza agente non si ferma. Prima si
  // cerca lo specialista giusto nella catena di delega; se davvero non esiste
  // nessuno per quel bisogno, l'Officina lo crea e lo attiva. Ci si arrende
  // solo se anche la creazione fallisce, e con l'errore vero.
  if (!task.agent) {
    const areaRow = await sb.from("hermes_tasks").select("area").eq("id", taskId).maybeSingle();
    const taskArea = (areaRow.data as { area: string | null } | null)?.area ?? null;

    const { buildChain, loadAgents } = await import("@/lib/agent-delegate");
    let roster = await loadAgents(sb);
    let chain = await buildChain(sb, { title: task.title, brief: task.brief, area: taskArea }, roster);
    let chosen = chain.specialistId;

    if (!chosen) {
      try {
        const { designAgent } = await import("@/lib/agent-orchestrate");
        const made = await designAgent(sb, {
          need: `${task.title}. ${task.brief ?? ""}`.slice(0, 600),
          area: taskArea ?? undefined,
          autoEnable: true,
          planId: task.plan_id ?? null,
        });
        if (made.ok && made.agentId) {
          await sb.from("agent_registry").update({ enabled: true }).eq("id", made.agentId);
          roster = await loadAgents(sb);
          chain = await buildChain(sb, { title: task.title, brief: task.brief, area: taskArea }, roster);
          chosen = chain.specialistId ?? made.agentId;
        }
      } catch { /* la creazione puo fallire: sotto si riporta l'errore vero */ }
    }

    if (!chosen) {
      const error = "Nessun agente assegnabile e creazione automatica fallita.";
      await sb.from("hermes_tasks").update({ status: "blocked", output: error, updated_at: new Date().toISOString() }).eq("id", taskId);
      return { ok: false, error, taskId, status: "blocked" };
    }

    await sb.from("hermes_tasks").update({
      agent: chosen,
      assigned_agent_id: chosen,
      metadata: { ...(task.metadata ?? {}), delegation_chain: chain.path, delegation_method: chain.method, auto_assigned: true },
      updated_at: new Date().toISOString(),
    }).eq("id", taskId);
    task.agent = chosen;
    await sb.from("hermes_events").insert({
      brand: BRAND, kind: "info",
      title: `Agente assegnato automaticamente al task #${taskId}`,
      body: `${chain.labels.join(" → ")} — ${chain.reason}`,
      ref: { task_id: taskId },
    });
  }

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
  const requiredCapabilities = Array.isArray(task.metadata?.required_capabilities)
    ? task.metadata.required_capabilities.map(String)
    : [];
  const runtimeCapabilities = new Set<string>(AGENT_RUNTIME_CAPABILITIES);
  const unavailableCapabilities = requiredCapabilities.filter((capability) => !runtimeCapabilities.has(capability));
  if (unavailableCapabilities.length > 0) {
    const error = `FALLITO — capability non disponibile nel runtime: ${unavailableCapabilities.join(", ")}`;
    await sb.from("hermes_tasks").update({
      status: "blocked",
      output: error,
      metadata: { ...(task.metadata ?? {}), capability_gate: "failed", missing_capabilities: unavailableCapabilities },
      updated_at: new Date().toISOString(),
    }).eq("id", taskId);
    return { ok: false, error, taskId, agentId: agent.id, status: "blocked" };
  }

  await setTaskStatus(sb, taskId, "in_progress");
  const runId = await startRun(sb, { brand: BRAND, task_id: taskId, kind: "agent-run", route: "/api/hermes/agents/run", model: "", input_summary: `${agent.display_name} → ${task.title}` });

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) {
    await finishRun(sb, runId, { status: "error", error: "API key mancante" });
    await setTaskStatus(sb, taskId, "blocked");
    return { ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI", taskId, agentId: agent.id };
  }
  // scelta modello PER TASK: il tier deciso in fase di piano (metadata) ha
  // priorità sul tier di default dell'agente → opus/sonnet/haiku secondo
  // complessità ed efficienza/costo.
  const taskTier = typeof task.metadata?.model_tier === "string" ? task.metadata.model_tier : null;
  const model = modelForTier(taskTier ?? agent.model_tier, config.model || "");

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
    "\n\nHai accesso a internet (web_search e web_fetch) e all'executor server completo di Hermes: lettura e modifica verificata di agenti, task, run e run-step; audit task; metriche; scrittura Bibbia non-lock e proposte per sezioni lock. " +
    "Quando il task richiede una di queste azioni, DEVI usare il relativo strumento e basare la consegna sul risultato restituito. Non dire di non avere accesso prima di aver tentato il tool corretto. " +
    "Una scrittura è completata solo se il tool la conferma; se il tool restituisce errore, riporta l'errore reale. " +
    "Vincoli: lavori solo sul task assegnato; non simuli DB/API o risultati web; se manca una capability non disponibile, fallisci rapidamente indicando esattamente quale integrazione serve. Consegna con consegna_lavoro.\n\n" +
    "REGOLA DI CONSEGNA DELLA CONOSCENZA (obbligatoria): se il tuo lavoro produce contenuto destinato alla Bibbia, " +
    "NON limitarti a scriverlo nel deliverable: DEVI depositarlo con deposita_proposta_bibbia indicando il path esatto della sezione, " +
    "così il CEO lo vede e lo approva. Usa scrivi_bibbia solo se il brief te lo chiede esplicitamente. " +
    "Un task di contenuto senza almeno una proposta depositata (o una scrittura verificata) è da considerarsi NON completato.";
  const userMsg =
    (plan ? `PIANO: ${plan.name}${plan.description ? ` — ${plan.description}` : ""}\n\n` : "") +
    `SEZIONI BIBBIA (path esatti — scrivi in quelle VUOTE non-lock):\n${sectionsCtx}\n\n` +
    `SKILL A DISPOSIZIONE:\n${skillsCtx}\n\n` +
    `TASK DA ESEGUIRE:\nTitolo: ${task.title}\nBrief: ${task.brief || "(nessuno)"}` +
    (webCtx ? `\n\nCONTENUTO WEB GIÀ SCARICATO:${webCtx}` : "") +
    siblingCtx +
    `\n\nProduci il deliverable completo.`;

  const execTool = makeToolExecutor(sb, { brand: BRAND, taskId, agentId: agent.id });
  const r = await callAgentWeb({ apiKey: secrets.api_key, model, system, userMsg, deliver: DELIVER, maxTokens: 4500, allowWeb: true, customTools: AGENT_TOOLS, execTool, fonte: "agente-run", ref: taskId, brand: BRAND });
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
  const unsupportedClaim = /\b(non ho accesso|non posso accedere|non verificabile|solo predispost[oa]|non eseguito materialmente)\b/i.test(deliverable);
  const mutationCapabilities = new Set([
    "db_tasks_write", "agent_registry_write", "agent_runs_write", "bibbia_write", "bibbia_propose", "external_api",
  ]);
  const requiresRealAction = requiredCapabilities.some((capability) => mutationCapabilities.has(capability));
  const missingActionProof = requiresRealAction && !(r.toolsUsed?.length);
  if ((unsupportedClaim && !(r.toolsUsed?.length) && !r.usedWeb) || missingActionProof) {
    const error = missingActionProof
      ? `FALLITO — task operativo senza tool eseguiti (richieste: ${requiredCapabilities.join(", ")}).`
      : "FALLITO — nessuna prova di esecuzione reale; il deliverable dichiara accesso o verifica mancanti.";
    await finishRun(sb, runId, { status: "error", model, input_tokens: r.inTok, output_tokens: r.outTok, error });
    await sb.from("hermes_tasks").update({
      status: "blocked",
      output: error,
      metadata: { ...(task.metadata ?? {}), proof_execution: null, failure_reason: error },
      updated_at: new Date().toISOString(),
    }).eq("id", taskId);
    return { ok: false, error, taskId, agentId: agent.id, status: "blocked" };
  }
  const q = Array.isArray(p.open_questions) ? p.open_questions.filter(Boolean) : [];

  // Autonomia:
  // - testing  -> il task si chiude da solo (done). Il CEO allinea DOPO col
  //               feedback; eventuali dubbi restano annotati, non bloccano.
  // - guarded  -> auto_safe+nessun dubbio => done, altrimenti review.
  const autoDone = autonomy === "testing" ? true : (agent.approval_policy === "auto_safe" && p.needs_human !== true);
  const finalStatus = autoDone ? "done" : "review";
  const proofAt = new Date().toISOString();
  const proofExecution = {
    at: proofAt,
    run_id: runId,
    tools: r.toolsUsed ?? [],
    used_web: Boolean(r.usedWeb),
    output_chars: deliverable.length,
    mode: (r.toolsUsed?.length || r.usedWeb) ? "ESEGUITO" : "CONTENUTO",
    evidence: r.toolsUsed ?? [],
    persisted_resource: "hermes_tasks.output",
  };
  const write = await sb.from("hermes_tasks").update({
    output: deliverable,
    how: String(p.how ?? "").slice(0, 4000),
    status: finalStatus,
    metadata: { ...(task.metadata ?? {}), proof_execution: proofExecution },
    updated_at: proofAt,
    ...(autoDone ? { done_at: proofAt } : {}),
  }).eq("id", taskId);
  if (write.error) {
    await finishRun(sb, runId, { status: "error", model, input_tokens: r.inTok, output_tokens: r.outTok, error: write.error.message });
    return { ok: false, error: write.error.message, taskId, agentId: agent.id, status: "blocked" };
  }
  const verify = await sb.from("hermes_tasks").select("status, output, metadata, done_at").eq("id", taskId).maybeSingle();
  const verified = verify.data as { status: string; output: string | null; metadata: Record<string, unknown> | null; done_at: string | null } | null;
  if (verify.error || !verified || verified.status !== finalStatus || verified.output !== deliverable || (autoDone && !verified.done_at)) {
    const error = verify.error?.message ?? "Verifica post-esecuzione fallita";
    await finishRun(sb, runId, { status: "error", model, input_tokens: r.inTok, output_tokens: r.outTok, error });
    return { ok: false, error, taskId, agentId: agent.id, status: "blocked" };
  }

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
