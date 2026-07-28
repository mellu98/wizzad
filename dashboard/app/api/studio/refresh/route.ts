import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { aggiornaJobInCorso } from "@/lib/studio/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const BRAND = "onyx";

// Il polling della UI: interroga il provider sui job in corso e restituisce
// lo stato aggiornato del progetto. Idempotente per costruzione.
export async function POST(req: Request) {
  let body: { progetto_id?: number };
  try { body = await req.json(); } catch { body = {}; }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const agg = await aggiornaJobInCorso(20);
  const supabase = getServerSupabase();
  const [scRes, jobRes, budRes] = await Promise.all([
    supabase.from("studio_scenes").select("*").eq("project_id", pid).eq("brand", BRAND).order("idx"),
    supabase.from("studio_jobs").select("id, scene_id, kind, status, progress, error, cost_estimate, cost_actual").eq("project_id", pid).in("status", ["queued", "running"]),
    supabase.from("v_ai_budget_today").select("daily_cap, residuo, speso").eq("brand", BRAND).maybeSingle(),
  ]);
  return NextResponse.json({
    ok: true,
    scene: scRes.data ?? [],
    job_attivi: jobRes.data ?? [],
    budget: budRes.data ?? null,
    aggiornati: agg,
  });
}
