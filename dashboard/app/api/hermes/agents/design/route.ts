import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { designAgent } from "@/lib/agent-orchestrate";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST { need, area?, name?, auto_enable? }
export async function POST(req: Request) {
  let body: { need?: string; area?: string; name?: string; auto_enable?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.need?.trim()) return NextResponse.json({ ok: false, error: "Descrivi il bisogno (need)" }, { status: 400 });
  const r = await designAgent(getServerSupabase(), { need: body.need, area: body.area, name: body.name, autoEnable: body.auto_enable });
  if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 502 });
  return NextResponse.json({ ok: true, agent_id: r.agentId ?? null, reused: r.reused ?? null });
}
