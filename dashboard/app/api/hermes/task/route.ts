import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";
const STATUSES = ["todo", "in_progress", "review", "done", "blocked"];

// POST { id, action: "move", status } | { id, action: "feedback", rating, note }
export async function POST(req: Request) {
  let body: { id?: number; action?: string; status?: string; rating?: string; note?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  const supabase = getServerSupabase();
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

  if (body.action === "feedback") {
    if (body.rating !== "ok" && body.rating !== "ko") {
      return NextResponse.json({ ok: false, error: "rating deve essere ok|ko" }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("hermes_tasks")
      .update({ feedback_rating: body.rating, feedback_note: body.note ?? null, updated_at: new Date().toISOString() })
      .eq("id", body.id).eq("brand", BRAND).select("title, skill").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    // il feedback negativo diventa knowledge da integrare nella skill (ciclo Improve)
    if (body.rating === "ko" && body.note) {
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
