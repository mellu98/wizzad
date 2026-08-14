import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
const STATUSES = ["todo", "in_progress", "review", "done", "blocked"];

// POST { id, action: "move", status } | { id, action: "feedback", rating, note }
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { id?: number; action?: string; status?: string; rating?: string; note?: string; title?: string; brief?: string; area?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  const supabase = getServerSupabase();

  // Creazione dalla lavagna: serve solo il titolo, il resto ha default sensati.
  if (body.action === "create") {
    const title = (body.title ?? "").trim();
    if (!title) return NextResponse.json({ ok: false, error: "Titolo mancante" }, { status: 400 });
    const { data, error } = await supabase.from("hermes_tasks").insert({
      brand: BRAND,
      title: title.slice(0, 200),
      brief: body.brief?.trim() || null,
      area: body.area ?? "planning",
      status: "todo",
      priority: 5,
    }).select("id, title").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, task: data });
  }

  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

  if (body.action === "move") {
    if (!body.status || !STATUSES.includes(body.status)) {
      return NextResponse.json({ ok: false, error: "status non valido" }, { status: 400 });
    }
    const patch: Record<string, unknown> = { status: body.status, updated_at: new Date().toISOString() };
    if (body.status === "done") patch.done_at = new Date().toISOString();
    const { data, error } = await supabase.from("hermes_tasks").update(patch).eq("id", body.id).eq("brand", BRAND).select("title").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    if (body.status === "done") {
      await supabase.from("hermes_events").insert({ brand: BRAND, kind: "task_done", title: "Task completato: " + (data?.title ?? body.id), ref: { task_id: body.id } });
    }
    return NextResponse.json({ ok: true });
  }

  // Azioni sull'intero flusso: il task padre e tutti i suoi sottotask.
  if (body.action === "pause_flow" || body.action === "resume_flow" || body.action === "delete_flow") {
    const kids = await supabase.from("hermes_tasks").select("id").eq("brand", BRAND).eq("parent_task_id", body.id);
    const ids = [body.id, ...(((kids.data as { id: number }[] | null) ?? []).map((k) => k.id))];
    const now = new Date().toISOString();

    if (body.action === "delete_flow") {
      const { error } = await supabase.from("hermes_tasks")
        .update({ status: "cancelled", archived_at: now, updated_at: now }).eq("brand", BRAND).in("id", ids);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      await supabase.from("hermes_events").insert({
        brand: BRAND, kind: "task_cancelled",
        title: `Flusso #${body.id} eliminato (${ids.length} task)`, ref: { task_id: body.id },
      });
      return NextResponse.json({ ok: true, affected: ids.length });
    }

    // pausa: i task non ancora terminali diventano blocked; ripresa: tornano todo
    const from = body.action === "pause_flow" ? ["todo", "in_progress"] : ["blocked"];
    const to = body.action === "pause_flow" ? "blocked" : "todo";
    const { error } = await supabase.from("hermes_tasks")
      .update({ status: to, updated_at: now }).eq("brand", BRAND).in("id", ids).in("status", from);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, affected: ids.length, paused: body.action === "pause_flow" });
  }

  if (body.action === "cancel") {
    // Cestina un task attivo: lo porta in 'cancelled' (storico, fuori dalla board
    // operativa) e traccia l'azione come evento. Reversibile riportandolo in 'todo'.
    const { data, error } = await supabase
      .from("hermes_tasks")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", body.id).eq("brand", BRAND).select("title").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    await supabase.from("hermes_events").insert({ brand: BRAND, kind: "task_cancelled", title: "Task cestinato: " + (data?.title ?? body.id), body: body.note ?? null, ref: { task_id: body.id } });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "archive" || body.action === "unarchive") {
    const archived_at = body.action === "archive" ? new Date().toISOString() : null;
    const { error } = await supabase.from("hermes_tasks").update({ archived_at }).eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "feedback") {
    if (body.rating !== "ok" && body.rating !== "ko") {
      return NextResponse.json({ ok: false, error: "rating deve essere ok|ko" }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("hermes_tasks")
      .update({ feedback_rating: body.rating, feedback_note: body.note ?? null, updated_at: new Date().toISOString() })
      .eq("id", body.id).eq("brand", BRAND).select("title, skill").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    // il feedback negativo diventa knowledge SOLO se è sostanziale (niente
    // "troppo lento": input spazzatura che fa girare a vuoto l'auto-miglioramento)
    if (body.rating === "ko" && body.note && body.note.trim().length >= 40) {
      await supabase.from("hermes_knowledge").insert({
        brand: BRAND, target_skill: data?.skill ?? null, kind: "nota",
        title: "Feedback CEO su: " + (data?.title ?? body.id), content: body.note,
      });
      await supabase.from("hermes_events").insert({
        brand: BRAND, kind: "improvement",
        title: "Feedback negativo registrato → knowledge per " + (data?.skill ?? "skill da assegnare"),
        body: body.note, ref: { task_id: body.id },
      });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "action non valida" }, { status: 400 });
}
