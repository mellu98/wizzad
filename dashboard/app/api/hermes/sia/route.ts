import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Dati per la vista "Flusso SIA" del playground: le fasi del ciclo
// Meta Agent → Agente → Esecuzione → Consegna → Miglioramento.
export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [plansRes, agentsRes, tasksRes, evtRes] = await Promise.all([
    supabase.from("hermes_plans").select("id, name, status").eq("brand", BRAND).in("status", ["active", "draft"]).order("id", { ascending: false }).limit(6),
    supabase.from("agent_registry").select("id, display_name, role, enabled, created_by, version, updated_at").neq("id", "agent-smith").order("priority"),
    supabase.from("hermes_tasks").select("id, title, status, agent, output, plan_id, updated_at").eq("brand", BRAND).is("archived_at", null).in("status", ["todo", "in_progress", "review", "done", "blocked"]).order("updated_at", { ascending: false }).limit(40),
    supabase.from("hermes_events").select("kind, title, body, created_at").eq("brand", BRAND).eq("kind", "improvement").not("title", "ilike", "Report piano%").order("created_at", { ascending: false }).limit(12),
  ]);

  const tasks = (tasksRes.data as { id: number; title: string; status: string; agent: string | null; output: string | null; plan_id: number | null; updated_at: string }[]) ?? [];
  // progresso per piano
  const plans = ((plansRes.data as { id: number; name: string; status: string }[]) ?? []).map((p) => {
    const ts = tasks.filter((t) => t.plan_id === p.id);
    return { ...p, total: ts.length, done: ts.filter((t) => t.status === "done").length };
  });

  return NextResponse.json({
    ok: true,
    plans,
    agents: agentsRes.data ?? [],
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, agent: t.agent, out: t.output ? t.output.slice(0, 160) : null })),
    improvements: evtRes.data ?? [],
  });
}
