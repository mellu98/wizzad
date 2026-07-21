import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { runAgentOnTask } from "@/lib/agent-run";
import { routeTask } from "@/lib/agent-orchestrate";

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

  const nextRes = await supabase.from("hermes_tasks").select("id, title, brief, agent").eq("brand", BRAND).eq("plan_id", body.plan_id).eq("status", "todo").order("priority").limit(1).maybeSingle();
  if (nextRes.error) return NextResponse.json({ ok: false, error: nextRes.error.message }, { status: 500 });
  const task = nextRes.data as { id: number; title: string; brief: string | null; agent: string | null } | null;

  const remaining = async () => {
    const { count } = await supabase.from("hermes_tasks").select("id", { count: "exact", head: true }).eq("brand", BRAND).eq("plan_id", body.plan_id).eq("status", "todo");
    return count ?? 0;
  };
  if (!task) return NextResponse.json({ ok: true, done: true, remaining: 0, message: "Piano completato." });

  // 1) agente (in-process, con autonomia)
  let agentId = task.agent;
  let created: string | null = null;
  if (!agentId) {
    const r = await routeTask(supabase, { taskId: task.id, title: task.title, brief: task.brief ?? "", autonomous: true });
    agentId = r.agentId;
    created = r.created;
    if (!agentId) {
      await supabase.from("hermes_tasks").update({ status: "blocked", updated_at: new Date().toISOString() }).eq("id", task.id);
      return NextResponse.json({ ok: false, error: `Nessun agente disponibile per "${task.title}"${r.error ? ` (${r.error})` : ""}`, task_id: task.id, task_title: task.title, remaining: await remaining() });
    }
  } else {
    await supabase.from("agent_registry").update({ enabled: true, status: "live" }).eq("id", agentId).eq("enabled", false);
  }

  // 2) esegui
  const run = await runAgentOnTask(supabase, task.id);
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
