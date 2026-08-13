import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { closeStaleRuns } from "@/lib/hermes/self-heal";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Stato "live" per il dock fluttuante: cosa sta facendo Hermes adesso.
// - task attivi (in_progress / review / todo)
// - ultimi run di telemetria (cosa è stato eseguito, con che esito)
export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  // Il dock fa polling di questo endpoint: ne approfittiamo per auto-chiudere le
  // run orfane, così l'UI non mostra mai attività "in corso" fantasma.
  await closeStaleRuns(supabase);
  const [tasksRes, runsRes] = await Promise.all([
    supabase
      .from("hermes_tasks")
      .select("id, title, status, agent, updated_at")
      .eq("brand", BRAND)
      .in("status", ["in_progress", "review", "todo", "blocked"])
      .order("priority")
      .limit(20),
    supabase
      .from("hermes_runs")
      .select("id, task_id, kind, model, route, status, total_tokens, cost_eur, error, started_at, finished_at")
      .eq("brand", BRAND)
      .order("started_at", { ascending: false })
      .limit(12),
  ]);

  return NextResponse.json({
    ok: !tasksRes.error && !runsRes.error,
    error: tasksRes.error?.message ?? runsRes.error?.message ?? null,
    tasks: tasksRes.data ?? [],
    runs: runsRes.data ?? [],
  });
}
