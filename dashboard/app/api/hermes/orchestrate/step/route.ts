import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { runAgentOnTask } from "@/lib/agent-run";
import { routeTask } from "@/lib/agent-orchestrate";
import { AGENT_RUNTIME_CAPABILITIES } from "@/lib/agent-tools";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const BRAND = "onyx";

// POST { plan_id } — esegue il PROSSIMO task 'todo' del piano:
// 1) assegna l'agente giusto (creandone e attivandone uno se serve) — in-process
// 2) fa girare l'agente sul task. Ritorna stato, agente, costo e quanti restano.
export async function POST(req: Request) {
  let body: { plan_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.plan_id) return NextResponse.json({ ok: false, error: "plan_id mancante" }, { status: 400 });
  const supabase = getServerSupabase();

  // self-healing: chiudi le run "fantasma" (running da troppo tempo per timeout
  // di funzione) prima di procedere, così non restano lock/costi appesi.
  const stale = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  await supabase.from("hermes_runs").update({ status: "error", error: "run interrotta (timeout): chiusa dal sistema", finished_at: new Date().toISOString() }).eq("status", "running").lt("started_at", stale);

  const nextRes = await supabase.from("hermes_tasks").select("id, title, brief, agent, assigned_agent_id, depends_on, metadata").eq("brand", BRAND).eq("plan_id", body.plan_id).eq("status", "todo").order("priority").limit(1).maybeSingle();
  if (nextRes.error) return NextResponse.json({ ok: false, error: nextRes.error.message }, { status: 500 });
  const task = nextRes.data as { id: number; title: string; brief: string | null; agent: string | null; assigned_agent_id: string | null; depends_on: number[] | null; metadata: Record<string, unknown> | null } | null;

  const remaining = async () => {
    const { count } = await supabase.from("hermes_tasks").select("id", { count: "exact", head: true }).eq("brand", BRAND).eq("plan_id", body.plan_id).eq("status", "todo");
    return count ?? 0;
  };
  if (!task) return NextResponse.json({ ok: true, done: true, remaining: 0, message: "Piano completato." });

  const dependencyIds = Array.isArray(task.depends_on) ? task.depends_on : [];
  if (dependencyIds.length > 0) {
    const dependenciesRes = await supabase.from("hermes_tasks").select("id, status, output").in("id", dependencyIds);
    const dependencies = (dependenciesRes.data as { id: number; status: string; output: string | null }[] | null) ?? [];
    const pendingDependencies = dependencyIds.filter((id) => {
      const dependency = dependencies.find((row) => row.id === id);
      return !dependency || dependency.status !== "done";
    });
    if (pendingDependencies.length > 0) {
      return NextResponse.json({
        ok: true,
        waiting: true,
        task_id: task.id,
        task_title: task.title,
        depends_on: pendingDependencies,
        message: `Task in attesa delle dipendenze: ${pendingDependencies.map((id) => `#${id}`).join(", ")}`,
        remaining: await remaining(),
      });
    }
  }

  // 1) agente (in-process, con autonomia)
  let agentId = task.assigned_agent_id ?? task.agent;
  let created: string | null = null;
  if (!agentId) {
    const r = await routeTask(supabase, {
      taskId: task.id,
      title: task.title,
      brief: task.brief ?? "",
      autonomous: true,
      requiredCapabilities: Array.isArray(task.metadata?.required_capabilities)
        ? task.metadata.required_capabilities.map(String)
        : [],
    });
    agentId = r.agentId;
    created = r.created;
    if (!agentId) {
      await supabase.from("hermes_tasks").update({ status: "blocked", updated_at: new Date().toISOString() }).eq("id", task.id);
      return NextResponse.json({ ok: false, error: `Nessun agente disponibile per "${task.title}"${r.error ? ` (${r.error})` : ""}`, task_id: task.id, task_title: task.title, remaining: await remaining() });
    }
  } else {
    await supabase.from("agent_registry").update({ enabled: true, status: "live" }).eq("id", agentId).eq("enabled", false);
  }

  const agentRes = await supabase.from("agent_registry").select("area, display_name, capabilities").eq("id", agentId).maybeSingle();
  const agentInfo = agentRes.data as { area: string; display_name: string; capabilities: unknown } | null;
  const agentArea = agentInfo?.area ?? "agents";
  const platformCapabilities = new Set<string>(AGENT_RUNTIME_CAPABILITIES);
  const agentCapabilities = Array.isArray(agentInfo?.capabilities) ? agentInfo.capabilities.map(String) : [];
  agentCapabilities.forEach((capability) => platformCapabilities.add(capability));
  const requiredCapabilities = Array.isArray(task.metadata?.required_capabilities)
    ? task.metadata.required_capabilities.map(String)
    : [];
  const missingCapabilities = requiredCapabilities.filter((capability) => !platformCapabilities.has(capability));

  const planBudgetRes = await supabase.from("v_hermes_plan_cost").select("tokens").eq("plan_id", body.plan_id).maybeSingle();
  const planTokens = Number((planBudgetRes.data as { tokens: number } | null)?.tokens ?? 0);
  if (planTokens >= 50_000) missingCapabilities.push("token_budget_50k");

  if (missingCapabilities.length > 0) {
    const reason = `FALLITO — capability-check: ${[...new Set(missingCapabilities)].join(", ")}`;
    await supabase.from("hermes_tasks").update({
      status: "cancelled",
      output: reason,
      metadata: {
        ...(task.metadata ?? {}),
        capability_gate: "failed",
        capability_gate_at: new Date().toISOString(),
        missing_capabilities: [...new Set(missingCapabilities)],
        routed_agent: agentId,
      },
      updated_at: new Date().toISOString(),
    }).eq("id", task.id);
    await supabase.from("hermes_events").insert({
      brand: BRAND, kind: "escalation", title: `Task #${task.id} cancellato dal capability gate`,
      body: reason, ref: { task_id: task.id, plan_id: body.plan_id, agent_id: agentId },
    });
    return NextResponse.json({ ok: false, cancelled: true, error: reason, task_id: task.id, missing_capabilities: [...new Set(missingCapabilities)], remaining: await remaining() }, { status: 422 });
  }

  await supabase.from("hermes_tasks").update({
    metadata: { ...(task.metadata ?? {}), capability_gate: "passed", capability_gate_at: new Date().toISOString(), routed_agent: agentId },
    updated_at: new Date().toISOString(),
  }).eq("id", task.id);

  // 2) esegui e registra il flow live nel Playground
  const operationalRes = await supabase.from("agent_runs").insert({
    agent: agentId,
    area: agentArea,
    task_id: task.id,
    status: "running",
    meta: { source: "/api/hermes/orchestrate/step", plan_id: body.plan_id, created_agent: created },
  }).select("id").single();
  const operationalRunId = (operationalRes.data as { id: number } | null)?.id ?? null;
  let workStepId: number | null = null;
  if (operationalRunId) {
    await supabase.from("agent_run_steps").insert({
      run_id: operationalRunId, agent: agentId, area: agentArea,
      step: created ? "Agent Smith ha creato e attivato lo specialista" : "Hermes ha selezionato lo specialista",
      status: "done", detail: { plan_id: body.plan_id, task_id: task.id, created_agent: created },
      finished_at: new Date().toISOString(),
    });
    const workStep = await supabase.from("agent_run_steps").insert({
      run_id: operationalRunId, agent: agentId, area: agentArea,
      step: "Agente in esecuzione: contesto, web, modello e strumenti",
      status: "running", detail: { task_title: task.title },
    }).select("id").single();
    workStepId = (workStep.data as { id: number } | null)?.id ?? null;
  }

  const run = await runAgentOnTask(supabase, task.id);
  if (workStepId) {
    await supabase.from("agent_run_steps").update({
      status: run.ok ? "done" : "error",
      detail: { final_status: run.status ?? null, error: run.error ?? null, deliverable: Boolean(run.deliverable) },
      finished_at: new Date().toISOString(),
    }).eq("id", workStepId);
  }
  if (operationalRunId) {
    await supabase.from("agent_run_steps").insert({
      run_id: operationalRunId, agent: agentId, area: agentArea,
      step: "Verifica del risultato e persistenza",
      status: run.ok ? "done" : "skipped",
      detail: { verified_output: Boolean(run.ok && run.deliverable), final_status: run.status ?? null },
      finished_at: new Date().toISOString(),
    });
    await supabase.from("agent_runs").update({
      status: run.ok ? "done" : "error",
      summary: run.ok ? `Task #${task.id} completato da ${agentInfo?.display_name ?? agentId}` : null,
      error: run.error ?? null,
      finished_at: new Date().toISOString(),
    }).eq("id", operationalRunId);
  }
  const rem = await remaining();
  const [costRes, planCostRes] = await Promise.all([
    supabase.from("v_hermes_task_cost").select("tokens, cost_eur").eq("task_id", task.id).maybeSingle(),
    supabase.from("v_hermes_plan_cost").select("tokens, cost_eur").eq("plan_id", body.plan_id).maybeSingle(),
  ]);
  const cost = costRes.data as { tokens: number; cost_eur: number } | null;
  const planCost = planCostRes.data as { tokens: number; cost_eur: number } | null;

  return NextResponse.json({
    ok: run.ok, error: run.error, task_id: task.id, task_title: task.title,
    agent_id: agentId, created_agent: created, status: run.status,
    deliverable: run.deliverable ? run.deliverable.slice(0, 400) : null,
    task_tokens: Number(cost?.tokens ?? 0), task_cost_eur: Number(cost?.cost_eur ?? 0),
    plan_tokens: Number(planCost?.tokens ?? 0), plan_cost_eur: Number(planCost?.cost_eur ?? 0),
    remaining: rem, done: rem === 0,
  });
}
