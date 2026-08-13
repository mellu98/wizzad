import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { decomposeTask } from "@/lib/agent-decompose";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST { task_id } — spezza un task in sottotask piccoli e li assegna.
// Non esegue: struttura il lavoro perché ogni pezzo giri in una chiamata breve.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { task_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.task_id) return NextResponse.json({ ok: false, error: "task_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("hermes_tasks")
    .select("id, title, brief, area, plan_id")
    .eq("id", body.task_id).eq("brand", BRAND).maybeSingle();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ ok: false, error: "Task inesistente" }, { status: 404 });

  const result = await decomposeTask(supabase, data as {
    id: number; title: string; brief: string | null; area: string | null; plan_id: number | null;
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
