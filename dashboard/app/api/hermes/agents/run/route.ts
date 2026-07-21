import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { runAgentOnTask } from "@/lib/agent-run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST { task_id } — esegue l'agente assegnato al task.
export async function POST(req: Request) {
  let body: { task_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.task_id) return NextResponse.json({ ok: false, error: "task_id mancante" }, { status: 400 });
  const r = await runAgentOnTask(getServerSupabase(), body.task_id);
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}
