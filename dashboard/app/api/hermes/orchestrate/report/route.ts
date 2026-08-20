import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

type TaskRow = {
  id: number;
  title: string;
  status: string;
  output: string | null;
  metadata: Record<string, unknown> | null;
  done_at: string | null;
};

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { plan_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.plan_id) return NextResponse.json({ ok: false, error: "plan_id mancante" }, { status: 400 });

  const db = getServerSupabase();
  const [planRes, tasksRes] = await Promise.all([
    db.from("hermes_plans").select("name").eq("id", body.plan_id).eq("brand", BRAND).maybeSingle(),
    db.from("hermes_tasks").select("id, title, status, output, metadata, done_at").eq("brand", BRAND).eq("plan_id", body.plan_id).order("priority"),
  ]);
  if (planRes.error) return NextResponse.json({ ok: false, error: planRes.error.message }, { status: 404 });
  if (tasksRes.error) return NextResponse.json({ ok: false, error: tasksRes.error.message }, { status: 500 });

  const tasks = (tasksRes.data as TaskRow[] | null) ?? [];
  if (tasks.length === 0) {
    return NextResponse.json({ ok: true, skipped: true, report: "NON FATTO | piano senza task", reason: "EMPTY_PLAN", cost_eur: 0, tokens: 0 });
  }

  const taskIds = tasks.map((task) => task.id);
  const costRes = await db.from("v_hermes_task_cost").select("task_id, tokens, cost_eur").in("task_id", taskIds);
  const costs = (costRes.data as { task_id: number; tokens: number; cost_eur: number }[] | null) ?? [];
  const lines = tasks.map((task) => {
    const proof = task.metadata?.proof_execution;
    const proofRecord = proof && typeof proof === "object" && !Array.isArray(proof) ? proof as Record<string, unknown> : null;
    const proofAt = typeof proofRecord?.at === "string" ? proofRecord.at : null;
    const verified = task.status === "done" && Boolean(task.done_at) && Boolean(task.output?.trim()) && Boolean(proofAt);
    const cost = costs.find((item) => item.task_id === task.id);
    const reason = verified
      ? `proof DB ${proofAt}`
      : task.status === "blocked" || task.status === "cancelled"
        ? task.output?.replace(/\s+/g, " ").trim().slice(0, 180) || `stato ${task.status}`
        : !task.output?.trim() ? "nessun output persistito" : !proofAt ? "proof-of-execution assente" : `stato reale ${task.status}`;
    return `#${task.id} | atteso: done | reale: ${verified ? "OK" : "FALLITO"} | motivo: ${reason} | token: ${Number(cost?.tokens ?? 0)}`;
  });

  const verifiedCount = lines.filter((line) => line.includes("| reale: OK |")).length;
  if (verifiedCount === 0) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      report: lines.join("\n"),
      reason: "NO_VERIFIED_DELIVERABLE",
      cost_eur: 0,
      tokens: 0,
    });
  }

  const report = lines.join("\n");
  const totalTokens = costs.reduce((sum, item) => sum + Number(item.tokens ?? 0), 0);
  const totalCost = costs.reduce((sum, item) => sum + Number(item.cost_eur ?? 0), 0);
  const allVerified = verifiedCount === tasks.length;
  const now = new Date().toISOString();
  await db.from("hermes_plans").update({
    last_report: report,
    report_at: now,
    ...(allVerified ? { status: "done" } : {}),
  }).eq("id", body.plan_id).eq("brand", BRAND);
  await db.from("hermes_events").insert({
    brand: BRAND,
    kind: allVerified ? "task_done" : "info",
    title: `Report essenziale: ${(planRes.data as { name: string }).name}`,
    body: report.slice(0, 1200),
    ref: { plan_id: body.plan_id },
  });

  return NextResponse.json({ ok: true, report, verified_tasks: verifiedCount, total_tasks: tasks.length, cost_eur: totalCost, tokens: totalTokens });
}
