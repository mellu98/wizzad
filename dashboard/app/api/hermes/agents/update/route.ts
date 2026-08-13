import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { snapshotAgentVersion, type AgentRow } from "@/lib/agents";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
const PROTECTED = new Set(["agent-smith", "orchestratore"]);

// POST { id, action: "toggle" | "save" | "rollback" | "delete", enabled?, instructions?, version? }
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { id?: string; action?: string; enabled?: boolean; instructions?: string; version?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.id || !body.action) return NextResponse.json({ ok: false, error: "id e action richiesti" }, { status: 400 });

  const supabase = getServerSupabase();
  const aRes = await supabase.from("agent_registry").select("*").eq("id", body.id).single();
  if (aRes.error) return NextResponse.json({ ok: false, error: aRes.error.message }, { status: 404 });
  const agent = aRes.data as AgentRow;

  if (body.action === "toggle") {
    const enabled = body.enabled ?? !agent.enabled;
    await supabase.from("agent_registry").update({ enabled, status: enabled ? "live" : "paused", updated_at: new Date().toISOString() }).eq("id", agent.id);
    await supabase.from("hermes_events").insert({ brand: BRAND, kind: "info", title: `Agente ${enabled ? "attivato" : "messo in pausa"}: ${agent.display_name}` });
    return NextResponse.json({ ok: true, enabled });
  }

  if (body.action === "save") {
    const instr = (body.instructions ?? "").trim();
    if (!instr) return NextResponse.json({ ok: false, error: "Istruzioni vuote" }, { status: 400 });
    if (instr === agent.instructions) return NextResponse.json({ ok: true, version: agent.version });
    await snapshotAgentVersion(supabase, { id: agent.id, version: agent.version, instructions: agent.instructions, created_by: agent.created_by }, "modifica manuale CEO");
    await supabase.from("agent_registry").update({ instructions: instr, version: agent.version + 1, updated_at: new Date().toISOString() }).eq("id", agent.id);
    return NextResponse.json({ ok: true, version: agent.version + 1 });
  }

  if (body.action === "rollback") {
    if (!body.version) return NextResponse.json({ ok: false, error: "version richiesta" }, { status: 400 });
    const vRes = await supabase.from("agent_registry_versions").select("instructions").eq("agent_id", agent.id).eq("version", body.version).maybeSingle();
    if (vRes.error || !vRes.data) return NextResponse.json({ ok: false, error: "Versione non trovata" }, { status: 404 });
    const instr = (vRes.data as { instructions: string }).instructions;
    await snapshotAgentVersion(supabase, { id: agent.id, version: agent.version, instructions: agent.instructions, created_by: agent.created_by }, `pre-rollback (a v${body.version})`);
    await supabase.from("agent_registry").update({ instructions: instr, version: agent.version + 1, updated_at: new Date().toISOString() }).eq("id", agent.id);
    await supabase.from("hermes_events").insert({ brand: BRAND, kind: "info", title: `Rollback agente ${agent.display_name} → contenuto v${body.version}` });
    return NextResponse.json({ ok: true, version: agent.version + 1 });
  }

  if (body.action === "delete") {
    if (PROTECTED.has(agent.id)) return NextResponse.json({ ok: false, error: "Agente di sistema: non eliminabile" }, { status: 400 });
    await supabase.from("agent_registry").delete().eq("id", agent.id);
    await supabase.from("hermes_events").insert({ brand: BRAND, kind: "info", title: `Agente eliminato: ${agent.display_name}` });
    return NextResponse.json({ ok: true, deleted: true });
  }

  return NextResponse.json({ ok: false, error: "Azione non valida" }, { status: 400 });
}
