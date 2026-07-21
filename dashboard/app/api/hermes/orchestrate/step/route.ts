import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { runAgentOnTask } from "@/lib/agent-run";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const BRAND = "onyx";

// POST { plan_id } — esegue il PROSSIMO task 'todo' del piano:
// 1) assegna l'agente giusto (creandone uno se serve, e attivandolo)
// 2) fa girare l'agente sul task
// Ritorna lo stato e quanti task restano, così il client può iterare.
export async function POST(req: Request) {
  let body: { plan_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.plan_id) return NextResponse.json({ ok: false, error: "plan_id mancante" }, { status: 400 });
  const supabase = getServerSupabase();
  const origin = new URL(req.url).origin;

  // prossimo task da fare
  const nextRes = await supabase.from("hermes_tasks").select("id, title, agent").eq("brand", BRAND).eq("plan_id", body.plan_id).eq("status", "todo").order("priority").limit(1).maybeSingle();
  if (nextRes.error) return NextResponse.json({ ok: false, error: nextRes.error.message }, { status: 500 });
  const task = nextRes.data as { id: number; title: string; agent: string | null } | null;

  const remaining = async () => {
    const { count } = await supabase.from("hermes_tasks").select("id", { count: "exact", head: true }).eq("brand", BRAND).eq("plan_id", body.plan_id).eq("status", "todo");
    return count ?? 0;
  };

  if (!task) return NextResponse.json({ ok: true, done: true, remaining: 0, message: "Piano completato: nessun task da eseguire." });

  // 1) assegna/crea l'agente (autonomia attiva)
  let agentId = task.agent;
  if (!agentId) {
    try {
      const rr = await fetch(`${origin}/api/hermes/agents/route`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task_id: task.id, autonomous: true }) });
      const rj = await rr.json();
      if (rj.ok) {
        agentId = rj.agent_id ?? rj.spawned ?? null;
        // un agente appena creato nasce spento: per eseguire va attivato + assegnato
        if (!rj.agent_id && rj.spawned) {
          await supabase.from("agent_registry").update({ enabled: true, status: "live", updated_at: new Date().toISOString() }).eq("id", rj.spawned);
          await supabase.from("hermes_tasks").update({ agent: rj.spawned, updated_at: new Date().toISOString() }).eq("id", task.id);
        }
      }
    } catch { /* gestito sotto */ }
  } else {
    // assicura che l'agente assegnato sia attivo
    await supabase.from("agent_registry").update({ enabled: true, status: "live" }).eq("id", agentId).eq("enabled", false);
  }

  if (!agentId) {
    await supabase.from("hermes_tasks").update({ status: "blocked", updated_at: new Date().toISOString() }).eq("id", task.id);
    return NextResponse.json({ ok: false, error: `Nessun agente disponibile per "${task.title}"`, task_id: task.id, remaining: await remaining() });
  }

  // 2) esegui
  const run = await runAgentOnTask(supabase, task.id);
  const rem = await remaining();

  // costo per azione: token e € spesi per produrre questo task
  const costRes = await supabase.from("v_hermes_task_cost").select("tokens, cost_eur, runs").eq("task_id", task.id).maybeSingle();
  const cost = costRes.data as { tokens: number; cost_eur: number; runs: number } | null;
  const planCostRes = await supabase.from("v_hermes_plan_cost").select("tokens, cost_eur").eq("plan_id", body.plan_id).maybeSingle();
  const planCost = planCostRes.data as { tokens: number; cost_eur: number } | null;

  return NextResponse.json({
    ok: run.ok, error: run.error, task_id: task.id, task_title: task.title,
    agent_id: agentId, status: run.status, deliverable: run.deliverable ? run.deliverable.slice(0, 400) : null,
    task_tokens: Number(cost?.tokens ?? 0), task_cost_eur: Number(cost?.cost_eur ?? 0),
    plan_tokens: Number(planCost?.tokens ?? 0), plan_cost_eur: Number(planCost?.cost_eur ?? 0),
    remaining: rem, done: rem === 0,
  });
}
