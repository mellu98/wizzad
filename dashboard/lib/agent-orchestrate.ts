import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, slugAgentId, snapshotAgentVersion, type ToolDef, type AgentRow } from "@/lib/agents";
import { startRun, finishRun, setTaskStatus } from "@/lib/hermes-run";
import { AGENT_RUNTIME_CAPABILITIES } from "@/lib/agent-tools";
import { buildChain, loadAgents } from "@/lib/agent-delegate";
import { brandAttivo } from "@/lib/brand";

type SB = ReturnType<typeof getServerSupabase>;

// ————— SIA · Improvement Agent: dopo un FALLIMENTO riscrive le istruzioni
// dell'agente per evitare che si ripeta. Guardia 30 min/agente per non
// bruciare token in loop. È il pezzo "impara e migliora" del ciclo SIA. —————
const IMPROVE_TOOL: ToolDef = {
  name: "migliora_agente",
  description: "Riscrive le istruzioni dell'agente per correggere la causa del fallimento, senza perdere ciò che funziona.",
  input_schema: {
    type: "object",
    properties: {
      instructions: { type: "string", description: "Le istruzioni COMPLETE e aggiornate dell'agente." },
      changelog: { type: "string", description: "1-3 punti: cosa hai cambiato e perché." },
    },
    required: ["instructions", "changelog"],
  },
};

export async function improveAgentFromRun(sb: SB, agentId: string, signal: string): Promise<void> {
  const BRAND = await brandAttivo();
  if (!agentId || agentId === "agent-smith") return;
  const aRes = await sb.from("agent_registry").select("*").eq("id", agentId).single();
  if (aRes.error) return;
  const agent = aRes.data as AgentRow;
  // guardia anti-loop: già migliorato negli ultimi 30 minuti?
  const last = await sb.from("agent_registry_versions").select("created_at").eq("agent_id", agentId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const lastAt = (last.data as { created_at: string } | null)?.created_at;
  if (lastAt && Date.now() - new Date(lastAt).getTime() < 30 * 60 * 1000) return;

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return;
  const model = modelForTier("reasoning", config.model || "");
  const system = "Sei l'Improvement Agent dell'Officina: dopo un fallimento migliori le istruzioni di un agente correggendo la causa concreta, mantenendo scopo e formato. In italiano.";
  const userMsg = `AGENTE: ${agent.display_name} (${agent.role})\nISTRUZIONI ATTUALI (v${agent.version}):\n${agent.instructions}\n\nSEGNALE DI FALLIMENTO:\n${signal.slice(0, 1500)}\n\nRiscrivi le istruzioni per evitare che si ripeta.`;
  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: IMPROVE_TOOL, maxTokens: 3000 });
  if (!r.ok || !r.input) return;
  const p = r.input as { instructions?: string; changelog?: string };
  const ni = String(p.instructions ?? "").trim();
  if (!ni) return;
  await snapshotAgentVersion(sb, { id: agent.id, version: agent.version, instructions: agent.instructions, created_by: agent.created_by }, `pre auto-improve v${agent.version}`);
  await sb.from("agent_registry").update({ instructions: ni, version: agent.version + 1, updated_at: new Date().toISOString() }).eq("id", agent.id);
  await sb.from("hermes_events").insert({ brand: BRAND, kind: "improvement", title: `Agente auto-migliorato (SIA): ${agent.display_name} → v${agent.version + 1}`, body: p.changelog ?? "" });
}

// ————— Meta-agente: progetta (o riusa) un agente. IN-PROCESS, niente self-fetch —————
const DESIGN_TOOL: ToolDef = {
  name: "progetta_agente",
  description: "Progetta un nuovo agente specialista, oppure indica di riusarne uno esistente.",
  input_schema: {
    type: "object",
    properties: {
      reuse_existing_id: { type: "string", description: "Se un agente esistente copre già il bisogno, il suo id. Altrimenti stringa vuota." },
      id: { type: "string" }, display_name: { type: "string" }, role: { type: "string" },
      area: { type: "string" }, mission: { type: "string" },
      instructions: { type: "string", description: "Manuale operativo dell'agente (system prompt)." },
      model_tier: { type: "string" }, approval_policy: { type: "string" }, max_cost_eur: { type: "number" },
      capabilities: { type: "array", items: { type: "string" } }, skills: { type: "array", items: { type: "string" } },
    },
    required: ["reuse_existing_id", "id", "display_name", "role", "area", "mission", "instructions", "model_tier", "approval_policy", "max_cost_eur"],
  },
};

export type DesignResult = { ok: boolean; agentId?: string; reused?: string; error?: string };

export async function designAgent(sb: SB, opts: { need: string; area?: string; name?: string; autoEnable?: boolean; planId?: number | null; unlocksTaskId?: number }): Promise<DesignResult> {
  const BRAND = await brandAttivo();
  const need = opts.need.trim();
  if (!need) return { ok: false, error: "Bisogno mancante" };

  const [smithRes, agentsRes, skillsRes] = await Promise.all([
    sb.from("agent_registry").select("instructions, model_tier").eq("id", "agent-smith").maybeSingle(),
    sb.from("agent_registry").select("id, display_name, role, area, mission, enabled"),
    sb.from("hermes_skills").select("name, description"),
  ]);
  const existing = (agentsRes.data as { id: string; display_name: string; role: string; area: string; mission: string; enabled: boolean }[]) ?? [];

  const designTaskRes = await sb.from("hermes_tasks").insert({
    brand: BRAND,
    plan_id: opts.planId ?? null,
    title: `Crea agente perfetto: ${need.slice(0, 70)}`,
    brief: `Agent Smith deve riusare un agente realmente compatibile oppure crearne, configurarne e attivarne uno nuovo. Bisogno operativo: ${need}`,
    agent: "agent-smith",
    assigned_agent_id: "agent-smith",
    area: "agents",
    status: "in_progress",
    priority: 0,
    metadata: { kind: "agent_creation", need, unlocks_task_id: opts.unlocksTaskId ?? null },
  }).select("id").single();
  const taskId = (designTaskRes.data as { id: number } | null)?.id ?? null;
  if (opts.unlocksTaskId && taskId) {
    await sb.from("hermes_tasks").update({
      depends_on: [taskId],
      metadata: { agent_gap: true, agent_creation_task_id: taskId, requested_role: need },
      updated_at: new Date().toISOString(),
    }).eq("id", opts.unlocksTaskId);
  }
  const runId = await startRun(sb, { brand: BRAND, task_id: taskId, kind: "agent-design", route: "lib:designAgent", model: "", input_summary: need });
  const fail = async (msg: string, model = "", inTok = 0, outTok = 0): Promise<DesignResult> => {
    await finishRun(sb, runId, { status: "error", model, input_tokens: inTok || null, output_tokens: outTok || null, error: msg });
    await setTaskStatus(sb, taskId, "blocked");
    return { ok: false, error: msg };
  };

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return fail("API key mancante");
  const model = modelForTier((smithRes.data as { model_tier?: string } | null)?.model_tier, config.model || "");

  const rosterCtx = existing.map((a) => `- ${a.id} · ${a.display_name} (${a.role}, area ${a.area}, ${a.enabled ? "attivo" : "spento"}): ${a.mission}`).join("\n");
  const skillsCtx = ((skillsRes.data as { name: string; description: string }[]) ?? []).map((s) => `- ${s.name}: ${s.description}`).join("\n");
  const userMsg =
    `ROSTER ATTUALE (riusa se copre già il bisogno):\n${rosterCtx || "(vuoto)"}\n\nSKILL:\n${skillsCtx || "(nessuna)"}\n\n` +
    `AREE VALIDE (usa SOLO una di queste): mission, agents, planning, finance, commerce, fulfillment, marketing, integrations, data, knowledge, system.\n\n` +
    `BISOGNO:\n${need}${opts.area ? `\n\nArea suggerita: ${opts.area}` : ""}${opts.name ? `\n\nNome: ${opts.name}` : ""}\n\nRiusa o progetta un agente specialista snello.`;

  const r = await callTool({ apiKey: secrets.api_key, model, system: (smithRes.data as { instructions?: string } | null)?.instructions ?? "", userMsg, tool: DESIGN_TOOL, maxTokens: 3000 });
  if (!r.ok || !r.input) return fail(r.error ?? "Progettazione fallita", model, r.inTok, r.outTok);
  const p = r.input as Record<string, unknown>;

  const reuse = String(p.reuse_existing_id ?? "").trim();
  if (reuse && existing.some((a) => a.id === reuse)) {
    if (opts.autoEnable) await sb.from("agent_registry").update({ enabled: true, status: "live" }).eq("id", reuse).eq("enabled", false);
    await finishRun(sb, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: `Riuso agente esistente: ${reuse}` });
    await setTaskStatus(sb, taskId, "done");
    await sb.from("hermes_events").insert({ brand: BRAND, kind: "info", title: `Riuso agente ${reuse}`, body: `Per "${need.slice(0, 80)}".` });
    return { ok: true, reused: reuse };
  }

  let id = slugAgentId(String(p.id ?? opts.name ?? p.display_name ?? "agente"));
  const taken = new Set(existing.map((a) => a.id));
  if (taken.has(id)) { let i = 2; while (taken.has(`${id}-${i}`)) i++; id = `${id}-${i}`; }
  const tiers = ["fast", "balanced", "reasoning", "vision"], policies = ["observe", "recommend", "approve", "auto_safe"];
  const tier = tiers.includes(String(p.model_tier)) ? String(p.model_tier) : "balanced";
  const policy = policies.includes(String(p.approval_policy)) ? String(p.approval_policy) : "approve";
  // area DEVE stare nell'enum del constraint, altrimenti l'INSERT fallisce e
  // blocca tutta la catena. Normalizza: mappa i sinonimi comuni, fallback 'agents'.
  const AREAS = ["mission", "agents", "planning", "finance", "commerce", "fulfillment", "marketing", "integrations", "data", "knowledge", "system"];
  const AREA_MAP: Record<string, string> = { research: "marketing", "web-research": "marketing", "market-research": "marketing", content: "marketing", copywriting: "marketing", creative: "marketing", ads: "marketing", brand: "marketing", strategy: "planning", strategia: "planning", ops: "mission", operations: "mission", sales: "commerce", vendite: "commerce", cro: "commerce", customer: "commerce", bibbia: "knowledge", analytics: "data", finance_ops: "finance" };
  const rawArea = String(p.area ?? opts.area ?? "agents").toLowerCase().trim();
  const area = AREAS.includes(rawArea) ? rawArea : (AREA_MAP[rawArea] ?? "agents");
  const instructions = String(p.instructions ?? "").trim();
  if (!instructions) return fail("Istruzioni agente mancanti", model, r.inTok, r.outTok);

  const { error: insErr } = await sb.from("agent_registry").insert({
    id, display_name: String(p.display_name ?? id), role: String(p.role ?? "Specialista"),
    area, mission: String(p.mission ?? need.slice(0, 140)),
    source: "hermes", status: opts.autoEnable ? "live" : "configured", enabled: !!opts.autoEnable, autonomy: 1,
    approval_policy: policy, trigger_type: "manual", cadence: "on demand", model_tier: tier,
    max_cost_eur: Number(p.max_cost_eur ?? 0.15) || 0.15,
    capabilities: Array.isArray(p.capabilities) ? p.capabilities : [], skills: Array.isArray(p.skills) ? p.skills : [],
    writes_to: [], priority: 100, created_by: "agent-smith", version: 1, instructions,
  });
  if (insErr) return fail(insErr.message, model, r.inTok, r.outTok);

  await snapshotAgentVersion(sb, { id, version: 1, instructions, created_by: "agent-smith" }, "creazione");
  await finishRun(sb, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: `Nuovo agente ${id} (${p.display_name})${opts.autoEnable ? " · attivato" : " · spento"}.\n${instructions.slice(0, 600)}` });
  await setTaskStatus(sb, taskId, "done");
  await sb.from("hermes_events").insert({ brand: BRAND, kind: "improvement", title: `Nuovo agente: ${p.display_name}`, body: `${p.role} · area ${area}.`, ref: { agent_id: id, task_id: taskId, run_id: runId } });
  return { ok: true, agentId: id };
}

// ————— Router: assegna (o crea) l'agente per un task. IN-PROCESS —————
const ROUTE_TOOL: ToolDef = {
  name: "assegna_agente",
  description: "Sceglie l'agente più adatto al task, o segnala che ne serve uno nuovo.",
  input_schema: {
    type: "object",
    properties: {
      agent_id: { type: "string", description: "id dell'agente scelto tra gli attivi. Vuoto se nessuno adatto." },
      confidence: { type: "number" }, reason: { type: "string" },
      need_new_agent: { type: "boolean" }, new_agent_brief: { type: "string" },
    },
    required: ["agent_id", "confidence", "reason", "need_new_agent"],
  },
};

export type RouteResult = { ok: boolean; agentId: string | null; created: string | null; needNew: boolean; reason: string; error?: string };

export async function routeTask(sb: SB, opts: { taskId?: number; title: string; brief?: string; autonomous?: boolean; requiredCapabilities?: string[] }): Promise<RouteResult> {
  const BRAND = await brandAttivo();
  const unsupported = (opts.requiredCapabilities ?? []).filter(
    (capability) => !new Set<string>(AGENT_RUNTIME_CAPABILITIES).has(capability)
  );
  if (unsupported.length > 0) {
    return {
      ok: false, agentId: null, created: null, needNew: false,
      reason: "capability runtime non disponibile",
      error: `FALLITO — capability gate router: ${unsupported.join(", ")}`,
    };
  }
  const agentsRes = await sb.from("agent_registry").select("id, display_name, role, area, mission, enabled").neq("id", "agent-smith");
  const pool = ((agentsRes.data as { id: string; display_name: string; role: string; area: string; mission: string; enabled: boolean }[]) ?? []).filter((a) => a.enabled);

  // ── Delega a livelli (Hermes → manager di area → specialista) ──────────────
  // Il salto Hermes→manager e, quando la corrispondenza è netta, anche
  // manager→specialista sono deterministici: nessun token speso.
  let taskArea: string | null = null;
  if (opts.taskId) {
    const t = await sb.from("hermes_tasks").select("area").eq("id", opts.taskId).maybeSingle();
    taskArea = (t.data as { area: string | null } | null)?.area ?? null;
  }
  const agentsForChain = await loadAgents(sb);
  const chain = await buildChain(sb, { title: opts.title, brief: opts.brief, area: taskArea }, agentsForChain);

  if (chain.specialistId && chain.method === "deterministico") {
    const runId0 = await startRun(sb, {
      brand: BRAND, task_id: opts.taskId ?? null, kind: "agent-route", route: "lib:routeTask(delega)",
      model: "", input_summary: `Delega: ${chain.labels.join(" → ")}`,
    });
    if (opts.taskId) {
      const cur = await sb.from("hermes_tasks").select("metadata").eq("id", opts.taskId).maybeSingle();
      const meta = ((cur.data as { metadata: Record<string, unknown> | null } | null)?.metadata) ?? {};
      await sb.from("hermes_tasks").update({
        agent: chain.specialistId,
        assigned_agent_id: chain.specialistId,
        metadata: { ...meta, delegation_chain: chain.path, delegation_method: chain.method },
        updated_at: new Date().toISOString(),
      }).eq("id", opts.taskId);
    }
    await finishRun(sb, runId0, {
      status: "success", model: "(nessuno)", input_tokens: 0, output_tokens: 0,
      output_summary: `${chain.labels.join(" → ")} — ${chain.reason}`,
    });
    return { ok: true, agentId: chain.specialistId, created: null, needNew: false, reason: chain.reason };
  }

  const runId = await startRun(sb, { brand: BRAND, task_id: opts.taskId ?? null, kind: "agent-route", route: "lib:routeTask", model: "", input_summary: `Routing: ${opts.title}` });
  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) { await finishRun(sb, runId, { status: "error", error: "API key mancante" }); return { ok: false, agentId: null, created: null, needNew: false, reason: "", error: "API key mancante" }; }
  const model = modelForTier("fast", config.model || "");

  // Contesto ristretto: se il manager di area esiste, il modello sceglie solo
  // fra i suoi specialisti invece che fra tutti gli agenti. Prompt più corto,
  // scelta più pertinente, meno token.
  const teamIds = new Set(agentsForChain.filter((a) => a.parent_agent_id === chain.managerId).map((a) => a.id));
  const routingPool = chain.managerId && teamIds.size > 0 ? pool.filter((a) => teamIds.has(a.id)) : pool;
  const rosterCtx = routingPool.length ? routingPool.map((a) => `- ${a.id} · ${a.display_name} (${a.role}, area ${a.area}): ${a.mission}`).join("\n") : "(nessun agente attivo)";
  const system = "Sei il router di Hermes: assegni ogni task all'agente specialista giusto. Tutti gli agenti attivi condividono l'executor server reale per agenti, task, run e step, oltre a web, metriche e Bibbia. Valuta quindi la specializzazione, non inventare mancanze di accesso. Se una capability richiesta non esiste nel runtime, il gate deterministico blocca prima di te. Preferisci un agente esistente adatto; need_new_agent solo se nessuno copre il dominio. In italiano.";
  const userMsg = `AGENTI ATTIVI:\n${rosterCtx}\n\nTASK:\nTitolo: ${opts.title}\nBrief: ${opts.brief || "(nessuno)"}\n\nScegli o segnala che serve un nuovo agente.`;

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: ROUTE_TOOL, maxTokens: 700 });
  if (!r.ok || !r.input) { await finishRun(sb, runId, { status: "error", model, input_tokens: r.inTok || null, output_tokens: r.outTok || null, error: r.error ?? "Routing fallito" }); return { ok: false, agentId: null, created: null, needNew: false, reason: "", error: r.error ?? "Routing fallito" }; }
  const p = r.input as { agent_id?: string; confidence?: number; reason?: string; need_new_agent?: boolean; new_agent_brief?: string };

  let chosen = pool.find((a) => a.id === p.agent_id)?.id ?? null;
  const confidence = Math.max(0, Math.min(100, Number(p.confidence ?? 0)));
  const needNew = p.need_new_agent === true || (!chosen && confidence < 50);
  let created: string | null = null;

  await finishRun(sb, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: `${chosen ? `→ ${chosen} (conf. ${confidence})` : "nessun agente adatto"} — ${p.reason ?? ""}` });

  // Autonomia: se serve, progetta (e attiva) un nuovo agente in-process.
  if (!chosen && needNew && opts.autonomous) {
    let planId: number | null = null;
    if (opts.taskId) {
      const taskContext = await sb.from("hermes_tasks").select("plan_id, area").eq("id", opts.taskId).maybeSingle();
      planId = (taskContext.data as { plan_id: number | null; area: string | null } | null)?.plan_id ?? null;
    }
    const d = await designAgent(sb, {
      need: (p.new_agent_brief || `${opts.title}. ${opts.brief ?? ""}`).trim(),
      autoEnable: true,
      planId,
      unlocksTaskId: opts.taskId,
    });
    if (d.ok) { created = d.agentId ?? d.reused ?? null; chosen = created; }
  }
  if (opts.taskId && chosen) {
    await sb.from("agent_registry").update({ enabled: true, status: "live" }).eq("id", chosen).eq("enabled", false);
    await sb.from("hermes_tasks").update({ agent: chosen, assigned_agent_id: chosen, updated_at: new Date().toISOString() }).eq("id", opts.taskId);
  }
  return { ok: true, agentId: chosen, created, needNew, reason: p.reason ?? "" };
}
