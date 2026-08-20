import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// POST { task_id, action: "cancel" | "block" | "reopen" | "delete" }
// cancel  -> ferma il task (status 'cancelled'): non verrà più eseguito.
// block   -> lo mette in 'blocked' (ritentabile con reset).
// reopen  -> torna a 'todo'.
// delete  -> rimuove il task (e le sue run) del tutto.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let b: { task_id?: number; action?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!b.task_id || !b.action) return NextResponse.json({ ok: false, error: "task_id e action richiesti" }, { status: 400 });
  const supabase = getServerSupabase();

  // Il task_id arriva dal browser: senza il brand, mandarne uno altrui
  // cancellava il task di un altro cliente.
  const tRes = await supabase.from("hermes_tasks").select("title, status").eq("id", b.task_id).eq("brand", BRAND).maybeSingle();
  if (tRes.error) return NextResponse.json({ ok: false, error: tRes.error.message }, { status: 500 });
  const task = tRes.data as { title: string; status: string } | null;
  if (!task) return NextResponse.json({ ok: false, error: "Task inesistente" }, { status: 404 });

  if (b.action === "delete") {
    await supabase.from("hermes_runs").delete().eq("brand", BRAND).eq("task_id", b.task_id);
    await supabase.from("hermes_tasks").delete().eq("id", b.task_id).eq("brand", BRAND);
    await supabase.from("hermes_events").insert({ brand: BRAND, kind: "info", title: `Task eliminato: ${task.title.slice(0, 60)}`, ref: { task_id: b.task_id } });
    return NextResponse.json({ ok: true, deleted: true });
  }

  const map: Record<string, string> = { cancel: "cancelled", block: "blocked", reopen: "todo" };
  const next = map[b.action];
  if (!next) return NextResponse.json({ ok: false, error: "Azione non valida" }, { status: 400 });

  await supabase.from("hermes_tasks").update({ status: next, updated_at: new Date().toISOString() }).eq("id", b.task_id).eq("brand", BRAND);
  await supabase.from("hermes_events").insert({
    brand: BRAND, kind: b.action === "cancel" ? "escalation" : "info",
    title: `Task ${b.action === "cancel" ? "fermato" : b.action === "block" ? "bloccato" : "riaperto"}: ${task.title.slice(0, 60)}`,
    body: `Da '${task.status}' a '${next}' dal CEO.`, ref: { task_id: b.task_id },
  });
  return NextResponse.json({ ok: true, status: next });
}
