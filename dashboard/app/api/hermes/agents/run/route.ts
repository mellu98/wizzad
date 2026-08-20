import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { runAgentOnTask } from "@/lib/agent-run";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function addStep(db: ReturnType<typeof getServerSupabase>, runId: number | null, agent: string, area: string, step: string, status: "running" | "done" | "error" | "skipped", detail: Record<string, unknown> = {}) {
  if (!runId) return null;
  const { data } = await db.from("agent_run_steps").insert({
    run_id: runId, agent, area, step, status, detail,
    ...(status === "running" ? {} : { finished_at: new Date().toISOString() }),
  }).select("id").single();
  return (data as { id: number } | null)?.id ?? null;
}

export async function POST(req: Request) {
  let body: { task_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.task_id) return NextResponse.json({ ok: false, error: "task_id mancante" }, { status: 400 });

  const BRAND = await brandAttivo();
  const db = getServerSupabase();
  const { data: task } = await db.from("hermes_tasks")
    .select("id, title, agent, assigned_agent_id, area")
    .eq("id", body.task_id).eq("brand", BRAND).maybeSingle();
  const taskRow = task as { id: number; title: string; agent: string | null; assigned_agent_id: string | null; area: string | null } | null;
  const agent = taskRow?.assigned_agent_id ?? taskRow?.agent ?? "unassigned";
  const area = taskRow?.area ?? "system";

  const { data: run } = await db.from("agent_runs").insert({
    brand: BRAND,
    agent, area, task_id: body.task_id, status: "running",
    meta: { source: "/api/hermes/agents/run", task_title: taskRow?.title ?? null },
  }).select("id").single();
  const runId = (run as { id: number } | null)?.id ?? null;

  await addStep(db, runId, agent, area, "Hermes ha selezionato e delegato il task", "done", { task_id: body.task_id });
  const workStepId = await addStep(db, runId, agent, area, "Agente in esecuzione: contesto, web, modello e strumenti", "running");

  const result = await runAgentOnTask(db, body.task_id);

  // L'agente puo' essere stato assegnato (o creato) durante l'esecuzione: la
  // run era stata aperta come "unassigned", la allineo all'agente vero.
  if (agent === "unassigned" && runId) {
    const after = await db.from("hermes_tasks").select("agent, assigned_agent_id").eq("id", body.task_id).eq("brand", BRAND).maybeSingle();
    const real = (after.data as { agent: string | null; assigned_agent_id: string | null } | null);
    const realAgent = real?.assigned_agent_id ?? real?.agent;
    if (realAgent) {
      await db.from("agent_runs").update({ agent: realAgent }).eq("id", runId);
      await db.from("agent_run_steps").update({ agent: realAgent }).eq("run_id", runId);
    }
  }
  if (workStepId) {
    await db.from("agent_run_steps").update({
      status: result.ok ? "done" : "error",
      detail: { status: result.status ?? null, error: result.error ?? null, deliverable: Boolean(result.deliverable) },
      finished_at: new Date().toISOString(),
    }).eq("id", workStepId);
  }
  await addStep(
    db, runId, agent, area, "Verifica del risultato e persistenza",
    result.ok ? "done" : "skipped",
    { verified_output: Boolean(result.ok && result.deliverable), final_status: result.status ?? null }
  );
  if (runId) {
    await db.from("agent_runs").update({
      status: result.ok ? "done" : "error",
      summary: result.ok ? `Task #${body.task_id} concluso con stato ${result.status ?? "completato"}` : null,
      error: result.error ?? null,
      finished_at: new Date().toISOString(),
    }).eq("id", runId);
  }

  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
