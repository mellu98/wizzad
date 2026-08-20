import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { routeTask } from "@/lib/agent-orchestrate";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST { task_id? | title, brief?, autonomous? }
export async function POST(req: Request) {
  let body: { task_id?: number; title?: string; brief?: string; autonomous?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const supabase = getServerSupabase();
  // Il task_id arriva dal browser: senza il brand si leggeva il titolo e il
  // brief del task di un altro cliente.
  const BRAND = await brandAttivo();
  let title = body.title ?? "", brief = body.brief ?? "";
  if (body.task_id) {
    const t = await supabase.from("hermes_tasks").select("title, brief").eq("id", body.task_id).eq("brand", BRAND).maybeSingle();
    if (t.data) { title = (t.data as { title: string }).title; brief = (t.data as { brief: string }).brief ?? ""; }
  }
  if (!title.trim()) return NextResponse.json({ ok: false, error: "Serve un task (task_id o title)" }, { status: 400 });

  const r = await routeTask(supabase, { taskId: body.task_id, title, brief, autonomous: body.autonomous });
  if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 502 });
  return NextResponse.json({ ok: true, agent_id: r.agentId, spawned: r.created, need_new_agent: r.needNew, reason: r.reason });
}
