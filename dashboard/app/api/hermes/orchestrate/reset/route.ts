import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// POST { plan_id } — riporta a 'todo' i task 'blocked' del piano (agente azzerato),
// così un nuovo giro di esecuzione li ritenta con l'engine corretto. Riattiva il piano.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { plan_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.plan_id) return NextResponse.json({ ok: false, error: "plan_id mancante" }, { status: 400 });
  const supabase = getServerSupabase();

  const { data, error } = await supabase.from("hermes_tasks")
    .update({ status: "todo", agent: null, updated_at: new Date().toISOString() })
    .eq("brand", BRAND).eq("plan_id", body.plan_id).eq("status", "blocked").select("id");
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  await supabase.from("hermes_plans").update({ status: "active" }).eq("id", body.plan_id).eq("brand", BRAND).neq("status", "done");
  return NextResponse.json({ ok: true, reset: (data as { id: number }[])?.length ?? 0 });
}
